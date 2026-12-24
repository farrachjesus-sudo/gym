import React from 'react';
import { Text, View } from 'react-native';
import { Badge, Button, Card, Empty } from './ui';
import { attempt, confirm } from './feedback';
import { CONCEPT_LABEL, METHOD_LABEL } from './PaymentForm';
import { PAYMENT_STATUS_LABEL, PAYMENT_TONE } from './labels';
import { useMe } from '../context/AuthContext';
import * as api from '../data/api';
import type { Payment } from '../domain/models';
import { formatCRC } from '../domain/money';
import { colors, spacing, type } from '../theme';
import { fmtDate } from '../utils/dates';

export function PaymentList({ payments, showPayer = false }: { payments: Payment[]; showPayer?: boolean }) {
  const me = useMe();
  if (!payments.length) return <Empty icon="cash-outline" title="Sin pagos registrados" />;
  return (
    <>
      {[...payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt)).map((p) => (
        <Card key={p.id}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: p.status === 'anulado' ? colors.textDim : colors.gold, fontSize: 20, fontWeight: '800', textDecorationLine: p.status === 'anulado' ? 'line-through' : 'none' }}>{formatCRC(p.amountCRC)}</Text>
              <Text style={type.body}>{CONCEPT_LABEL[p.concept]}{showPayer ? ` · ${p.payerName}` : ''}</Text>
              <Text style={type.small}>{fmtDate(p.paidAt)} · {METHOD_LABEL[p.method]}{p.reference ? ` · Ref. ${p.reference}` : ''}</Text>
              {p.provider === 'paypal' ? <Text style={[type.small, { color: colors.gold }]}>PayPal · Cobro {p.providerTx}</Text> : null}
              {p.provider === 'tilopay' ? (
                <Text style={[type.small, { color: colors.gold }]}>
                  💳 {p.cardBrand || 'Tarjeta'}{p.cardLast4 ? ` •••• ${p.cardLast4}` : ''} · Transacción {p.providerTx}{p.authCode ? ` · Autorización ${p.authCode}` : ''}
                </Text>
              ) : null}
              {p.notes ? <Text style={type.small}>{p.notes}</Text> : null}
              {p.confirmedAt ? <Text style={type.small}>Confirmado el {fmtDate(p.confirmedAt)}</Text> : null}
            </View>
            <Badge label={PAYMENT_STATUS_LABEL[p.status]} tone={PAYMENT_TONE[p.status]} />
          </View>
          {p.status === 'registrado' ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
              <Button small style={{ flex: 1 }} icon="checkmark" label="Confirmar pago"
                onPress={async () => { if (await confirm('Confirmar pago', `¿Verificaste la recepción de ${formatCRC(p.amountCRC)}?`, 'Confirmar')) attempt(() => api.confirmPayment(me, p.id), 'Pago confirmado'); }} />
              <Button small variant="danger" label="Anular"
                onPress={async () => { if (await confirm('Anular pago', 'El pago dejará de contar.', 'Anular', true)) attempt(() => api.voidPayment(me, p.id)); }} />
            </View>
          ) : null}
        </Card>
      ))}
    </>
  );
}
