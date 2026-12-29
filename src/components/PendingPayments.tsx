import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card } from './ui';
import { PendingMonths, ReceiptPhoto } from './Membership';
import { attempt, confirm } from './feedback';
import { useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { formatCRC } from '../domain/money';
import { enrollmentReference, shownEmail } from '../domain/rules';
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
  const claims = (db.paymentClaims ?? []).filter((c) => c.status === 'pendiente');
  const lastClaim = (id: string) => claims.filter((c) => c.enrollmentId === id && c.kind === 'inscripcion').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  /** La foto más reciente, aunque el último aviso no la traiga. */
  const lastPhoto = (id: string) => claims.filter((c) => c.enrollmentId === id && c.photo).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.photo;
  // Primero los que avisaron por el asistente que ya pagaron.
  const waiting = db.enrollments
    .filter((e) => e.userId && !e.free && (e.status === 'solicitada' || e.status === 'pendiente_pago'))
    .sort((a, b) => (lastClaim(b.id) ? 1 : 0) - (lastClaim(a.id) ? 1 : 0) || a.createdAt.localeCompare(b.createdAt));
  const claimed = waiting.filter((e) => lastClaim(e.id)).length;
  const months = <PendingMonths />;
  if (!waiting.length) return months;

  const confirmSinpe = async (id: string) => {
    const e = waiting.find((x) => x.id === id)!;
    const c = lastClaim(e.id);
    if (!(await confirm('Confirmar pago SINPE', `¿Ya viste en tu banco el SINPE de ${formatCRC(e.feeCRC)} de ${e.fullName}${c?.receipt ? ` (comprobante ${c.receipt})` : ''} con la descripción ${enrollmentReference(e.id)}?`, 'Sí, confirmar'))) return;
    setBusy(id);
    await attempt(async () => {
      const p = await api.recordPayment(me, {
        enrollmentId: e.id, payerName: e.fullName, concept: 'inscripcion', amountCRC: e.feeCRC, method: 'sinpe_movil',
        reference: c?.receipt ? `Comprobante ${c.receipt}` : enrollmentReference(e.id), paidAt: new Date().toISOString(), notes: 'Confirmado desde Pagos por revisar.',
      });
      await api.confirmPayment(me, p.id);
    }, `${e.fullName.split(' ')[0]} ya puede entrar: su asistente le dio su código de acceso.`);
    setBusy(null);
  };

  return (
    <>
    <Card highlight>
      <Text style={type.overline}>PAGOS POR REVISAR · {waiting.length}{claimed ? ` · 🔔 ${claimed} ${claimed === 1 ? 'DICE QUE YA PAGÓ' : 'DICEN QUE YA PAGARON'}` : ''}</Text>
      <Text style={[type.small, { marginTop: 4, marginBottom: spacing.sm }]}>
        Mira en tu banco si el SINPE llegó (la descripción trae su referencia) y responde. Si dices que sí, su cuenta se activa al instante.
      </Text>
      {waiting.map((e) => (
        <View key={e.id} style={{ paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>
          <Text style={type.subtitle}>¿Te llegó el SINPE de {e.fullName} por {formatCRC(e.feeCRC)}?</Text>
          <Text style={type.small}>{shownEmail(e.email) || 'Se registró solo con usuario'} · desde {fmtDateTime(e.createdAt)}</Text>
          <Text style={[type.small, { color: colors.gold }]}>Referencia {enrollmentReference(e.id)} · {formatCRC(e.feeCRC)}</Text>
          {lastClaim(e.id) ? (
            <View style={{ marginTop: 6, padding: spacing.sm, borderRadius: 10, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.gold }}>
              <Text style={[type.small, { color: colors.white, fontWeight: '700' }]}>
                🤖 Asistente: {e.fullName.split(' ')[0]} dice que ya pagó{lastClaim(e.id)!.receipt ? ` · comprobante ${lastClaim(e.id)!.receipt}` : ''} · {fmtDateTime(lastClaim(e.id)!.createdAt)}
              </Text>
              {lastPhoto(e.id) ? <ReceiptPhoto path={lastPhoto(e.id)!} /> : null}
              <Text style={type.small}>Revisa tu banco antes de confirmar: ni el aviso ni la foto son un pago.</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
            <Button small style={{ flex: 1 }} icon="checkmark" label="Sí, llegó" loading={busy === e.id} disabled={busy != null} onPress={() => confirmSinpe(e.id)} />
            {lastClaim(e.id) ? (
              <Button small variant="outline" label="No llegó" disabled={busy != null} onPress={async () => {
                if (await confirm('Pago no encontrado', `Se le avisará a ${e.fullName} que no encontraste su pago para que lo revise y suba otra foto.`, 'Avisarle', true)) {
                  await attempt(async () => { for (const c of claims.filter((x) => x.enrollmentId === e.id)) await api.rejectClaim(me, c.id); });
                }
              }} />
            ) : null}
            <Button small variant="outline" label="Ver" onPress={() => router.push(`/admin/inscripcion/${e.id}`)} />
          </View>
        </View>
      ))}
    </Card>
    {months}
    </>
  );
}
