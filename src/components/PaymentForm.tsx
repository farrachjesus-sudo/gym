import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Field, Segmented } from './ui';
import { attempt } from './feedback';
import { useMe } from '../context/AuthContext';
import * as api from '../data/api';
import type { PaymentConcept, PaymentMethod } from '../domain/models';
import { formatCRC, parseCRC } from '../domain/money';
import { spacing, type } from '../theme';
import { parseLocal, ymd } from '../utils/dates';

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  sinpe_movil: 'SINPE Móvil', efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta', paypal: 'PayPal', otro: 'Otro',
};
export const CONCEPT_LABEL: Record<PaymentConcept, string> = {
  inscripcion: 'Inscripción', mensualidad: 'Mensualidad', sesion: 'Sesión', paquete: 'Paquete', plan: 'Plan', otro: 'Otro',
};

/** Registro manual de pagos (queda pendiente de confirmación). */
export function PaymentForm({ enrollmentId, clientId, payerName, defaultConcept = 'inscripcion', defaultAmount, onDone }: {
  enrollmentId?: string; clientId?: string; payerName: string; defaultConcept?: PaymentConcept; defaultAmount?: number; onDone?: () => void;
}) {
  const me = useMe();
  const db = api;
  const [amount, setAmount] = useState(defaultAmount ? String(defaultAmount) : '');
  const [method, setMethod] = useState<PaymentMethod>('sinpe_movil');
  const [concept, setConcept] = useState<PaymentConcept>(defaultConcept);
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(ymd(new Date()));
  const [notes, setNotes] = useState('');
  const parsed = parseCRC(amount);

  const save = async () => {
    const iso = parseLocal(date, '12:00');
    const ok = await attempt(async () => {
      if (!iso) throw new db.AppError('Fecha no válida (AAAA-MM-DD).');
      if (!parsed) throw new db.AppError('Importe no válido.');
      await db.recordPayment(me, { enrollmentId, clientId, payerName, concept, amountCRC: parsed, method, reference, paidAt: iso, notes });
    }, 'Pago registrado. Confírmalo cuando lo hayas verificado.');
    if (ok) onDone?.();
  };

  return (
    <Card highlight>
      <Text style={[type.subtitle, { marginBottom: spacing.md }]}>Registrar pago</Text>
      {!enrollmentId ? (
        <Segmented<PaymentConcept> label="Concepto" value={concept} onChange={setConcept}
          options={(['sesion', 'paquete', 'plan', 'otro'] as PaymentConcept[]).map((c) => ({ value: c, label: CONCEPT_LABEL[c] }))} />
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}><Field label="Importe (₡ CRC)" keyboardType="number-pad" value={amount} onChangeText={setAmount} hint={parsed ? formatCRC(parsed) : undefined} /></View>
        <View style={{ flex: 1 }}><Field label="Fecha (AAAA-MM-DD)" value={date} onChangeText={setDate} /></View>
      </View>
      <Segmented<PaymentMethod> label="Método" value={method} onChange={setMethod}
        options={(['sinpe_movil', 'tarjeta', 'efectivo', 'transferencia'] as PaymentMethod[]).map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />
      <Field label="Referencia / comprobante" value={reference} onChangeText={setReference} placeholder="N.º de comprobante SINPE, transacción…" />
      <Field label="Notas" value={notes} onChangeText={setNotes} />
      <Button label="Guardar pago" icon="save-outline" onPress={save} />
    </Card>
  );
}
