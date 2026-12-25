import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card } from './ui';
import { attempt, confirm } from './feedback';
import { useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { formatCRC } from '../domain/money';
import { enrollmentReference } from '../domain/rules';
import { colors, spacing, type } from '../theme';
import { fmtDateTime } from '../utils/dates';

/**
 * Panel del entrenador: clientes que crearon su cuenta y esperan que revises su pago. Al confirmar el SINPE,
 * el servidor activa la cuenta y el asistente del cliente le avisa y le da su código de acceso.
 */
export function PendingPayments() {
  const me = useMe();
  const db = useDb();
  const [busy, setBusy] = useState<string | null>(null);
  const waiting = db.enrollments
    .filter((e) => e.userId && !e.free && (e.status === 'solicitada' || e.status === 'pendiente_pago'))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (!waiting.length) return null;

  const confirmSinpe = async (id: string) => {
    const e = waiting.find((x) => x.id === id)!;
    if (!(await confirm('Confirmar pago SINPE', `¿Ya viste en tu banco el SINPE de ${formatCRC(e.feeCRC)} de ${e.fullName} con la descripción ${enrollmentReference(e.id)}?`, 'Sí, confirmar'))) return;
    setBusy(id);
    await attempt(async () => {
      const p = await api.recordPayment(me, {
        enrollmentId: e.id, payerName: e.fullName, concept: 'inscripcion', amountCRC: e.feeCRC, method: 'sinpe_movil',
        reference: enrollmentReference(e.id), paidAt: new Date().toISOString(), notes: 'Confirmado desde Pagos por revisar.',
      });
      await api.confirmPayment(me, p.id);
    }, `${e.fullName.split(' ')[0]} ya puede entrar: su asistente le dio su código de acceso.`);
    setBusy(null);
  };

  return (
    <Card highlight>
      <Text style={type.overline}>PAGOS POR REVISAR · {waiting.length}</Text>
      <Text style={[type.small, { marginTop: 4, marginBottom: spacing.sm }]}>
        Revisa en tu banco el SINPE de cada cliente (la descripción trae su referencia) y confírmalo. Su cuenta se activa al instante.
      </Text>
      {waiting.map((e) => (
        <View key={e.id} style={{ paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>
          <Text style={type.subtitle}>{e.fullName}</Text>
          <Text style={type.small}>{e.email} · desde {fmtDateTime(e.createdAt)}</Text>
          <Text style={[type.small, { color: colors.gold }]}>Referencia {enrollmentReference(e.id)} · {formatCRC(e.feeCRC)}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
            <Button small style={{ flex: 1 }} icon="checkmark" label="Confirmar SINPE" loading={busy === e.id} disabled={busy != null} onPress={() => confirmSinpe(e.id)} />
            <Button small variant="outline" label="Ver" onPress={() => router.push(`/admin/inscripcion/${e.id}`)} />
          </View>
        </View>
      ))}
    </Card>
  );
}
