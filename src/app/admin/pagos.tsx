import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Chip, Header, Screen, Stat } from '../../components/ui';
import { PaymentList } from '../../components/PaymentList';
import { useDb } from '../../data/store';
import type { PaymentStatus } from '../../domain/models';
import { formatCRC } from '../../domain/money';
import { spacing, type } from '../../theme';

export default function Pagos() {
  const db = useDb();
  const [st, setSt] = useState<PaymentStatus | 'all'>('registrado');
  const list = db.payments.filter((p) => st === 'all' || p.status === st);
  const sum = (s: PaymentStatus) => db.payments.filter((p) => p.status === s).reduce((a, p) => a + p.amountCRC, 0);
  return (
    <Screen>
      <Header overline="FINANZAS · CRC" title="Pagos" />
      <View style={{ flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md }}>
        <Stat label="Confirmado" value={formatCRC(sum('confirmado'))} />
        <Stat label="Por confirmar" value={formatCRC(sum('registrado'))} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        {([['registrado', 'Por confirmar'], ['confirmado', 'Confirmados'], ['anulado', 'Anulados'], ['all', 'Historial completo']] as const).map(([v, l]) => (
          <Chip key={v} label={l} active={st === v} onPress={() => setSt(v)} />
        ))}
      </ScrollView>
      <PaymentList payments={list} showPayer />
      <Card style={{ marginTop: spacing.lg }}>
        <Text style={type.overline}>PASARELAS DE PAGO</Text>
        <Text style={[type.small, { marginTop: 6 }]}>
          Los pagos con tarjeta por Tilopay se verifican con Tilopay y aparecen aquí confirmados, con la transacción y la tarjeta. Los pagos por SINPE, efectivo o transferencia los registras y confirmas tú.
        </Text>
        <Button small variant="outline" icon="card-outline" label="Ver pagos con tarjeta y PayPal" style={{ marginTop: spacing.sm }} onPress={() => router.push('/admin/tarjetas')} />
      </Card>
    </Screen>
  );
}
