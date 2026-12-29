import { shownEmail } from '../../domain/rules';
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, Chip, Empty, Header, Screen, Stat } from '../../components/ui';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import type { CardOrder } from '../../domain/models';
import { formatCRC } from '../../domain/money';
import { colors, spacing, type } from '../../theme';
import { fmtDateTime } from '../../utils/dates';

const TONE = { aprobada: 'success', rechazada: 'danger', pendiente: 'muted' } as const;
const LABEL = { aprobada: 'Aprobada', rechazada: 'Rechazada', pendiente: 'Pendiente' } as const;

/** Cada intento de pago con tarjeta por Tilopay: cliente, monto, estado, transacción y tarjeta. */
export default function Tarjetas() {
  const db = useDb();
  const [st, setSt] = useState<CardOrder['status'] | 'all'>('all');
  const orders = db.cardOrders ?? [];
  const list = orders.filter((o) => st === 'all' || o.status === st);
  const approved = orders.filter((o) => o.status === 'aprobada');
  return (
    <Screen>
      <Header overline="TILOPAY · PAYPAL" title="Pagos en línea" />
      <View style={{ flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md }}>
        <Stat label="Cobrado en línea" value={formatCRC(approved.reduce((a, o) => a + o.amountCRC, 0))} icon="card-outline" />
        <Stat label="Aprobadas" value={approved.length} icon="checkmark-circle-outline" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        {([['all', 'Todas'], ['aprobada', 'Aprobadas'], ['rechazada', 'Rechazadas'], ['pendiente', 'Pendientes']] as const).map(([v, l]) => (
          <Chip key={v} label={l} active={st === v} onPress={() => setSt(v)} />
        ))}
      </ScrollView>
      {api.MODE !== 'remote' ? <Empty icon="cloud-offline-outline" title="Necesita el servidor en línea" /> : null}
      {list.length ? list.map((o) => {
        const e = db.enrollments.find((x) => x.id === o.enrollmentId);
        return (
          <Card key={o.id} onPress={e ? () => router.push(`/admin/inscripcion/${e.id}`) : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={type.subtitle}>{e?.fullName ?? 'Cliente'}</Text>
                {e ? <Text style={type.small}>{[shownEmail(e.email), e.phone].filter(Boolean).join(' · ')}</Text> : null}
                <Text style={{ color: colors.gold, fontSize: 20, fontWeight: '800', marginTop: 4 }}>
                  {o.expectedCurrency && o.expectedCurrency !== 'CRC' ? `${o.expectedAmount?.toFixed(2)} ${o.expectedCurrency}` : formatCRC(o.amountCRC)}
                </Text>
                <Text style={[type.small, { color: colors.gold }]}>{o.provider === 'paypal' ? 'PayPal' : 'Tarjeta · Tilopay'}</Text>
                <Text style={type.small}>{fmtDateTime(o.updatedAt || o.createdAt)} · Orden {o.orderNumber}</Text>
                {o.txId ? <Text style={type.small}>Transacción {o.provider === 'paypal' ? 'PayPal' : 'Tilopay'} {o.txId}{o.authCode ? ` · Autorización ${o.authCode}` : ''}</Text> : null}
                {o.provider !== 'paypal' && (o.cardLast4 || o.cardBrand) ? <Text style={type.small}>💳 {o.cardBrand || 'Tarjeta'}{o.cardLast4 ? ` •••• ${o.cardLast4}` : ''}</Text> : null}
                {o.message && o.status !== 'aprobada' ? <Text style={[type.small, { color: colors.gold }]}>{o.message}</Text> : null}
              </View>
              <Badge label={LABEL[o.status]} tone={TONE[o.status]} />
            </View>
          </Card>
        );
      }) : api.MODE === 'remote' ? <Empty icon="card-outline" title="Sin pagos en línea todavía" text="Cuando un cliente pague con tarjeta o PayPal, aparecerá aquí con su transacción." /> : null}
    </Screen>
  );
}
