import React, { useEffect, useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Badge, Button, Card, Field } from './ui';
import { attempt, confirm, notify } from './feedback';
import { useAuth, useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import type { ClaimKind, PaymentMethod, User } from '../domain/models';
import { formatCRC, parseCRC } from '../domain/money';
import { membership, monthlyReference } from '../domain/rules';
import { useNow } from '../hooks/useNow';
import { colors, radius, spacing, type } from '../theme';
import { fmtDateTime, fmtDue } from '../utils/dates';

export function MembershipBadge({ paidUntil }: { paidUntil?: string }) {
  const m = membership(paidUntil, useNow());
  if (m.state === 'sin_vencimiento') return null;
  return m.state === 'vencida' ? <Badge label="Mes vencido" tone="danger" />
    : <Badge label={`Vence ${fmtDue(paidUntil!)}`} tone={m.state === 'por_vencer' ? 'warning' : 'success'} />;
}

/** Aviso en Inicio cuando faltan 2 días o menos. */
export function DueSoonBanner() {
  const me = useMe();
  const m = membership(me.paidUntil, useNow());
  if (m.state !== 'por_vencer') return null;
  return (
    <Card highlight onPress={() => router.push('/mensualidad')}>
      <Text style={type.overline}>⏰ TU MENSUALIDAD VENCE {m.days === 0 ? 'HOY' : m.days === 1 ? 'MAÑANA' : `EN ${m.days} DÍAS`}</Text>
      <Text style={[type.small, { marginTop: 4 }]}>Vence el {fmtDue(me.paidUntil!)}. Toca aquí para pagar y no perder tu acceso.</Text>
    </Card>
  );
}

/** Elige la foto del SINPE, la sube y avisa al entrenador. Devuelve true si se envió. No marca nada como pagado. */
export function useReceiptPick(kind: ClaimKind) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const pick = async (): Promise<boolean> => {
    if (!user) return false;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, allowsMultipleSelection: false });
    if (r.canceled || !r.assets[0]) return false;
    const a = r.assets[0];
    setBusy(true);
    const sent = await attempt(async () => {
      const photo = await api.uploadReceipt(user, { uri: a.uri, mimeType: a.mimeType, size: a.fileSize, file: a.file });
      const res = await api.reportPayment({ photo, kind });
      if (res === 'ya_confirmado') await api.refresh();
    }, 'Foto enviada. Tu entrenador la revisará y confirmará tu pago.');
    setBusy(false);
    return sent;
  };
  return { pick, busy };
}

/** Botón del cliente para subir la foto del SINPE. */
export function ReceiptUpload({ kind, compact }: { kind: ClaimKind; compact?: boolean }) {
  const { user } = useAuth();
  const db = useDb();
  const { pick, busy } = useReceiptPick(kind);
  if (!user || api.MODE !== 'remote') return null;
  const last = (db.paymentClaims ?? []).filter((c) => c.userId === user.id && c.kind === kind).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const status = last?.status === 'pendiente'
    ? { c: colors.gold, t: `${last.photo ? '📷 Foto enviada' : '📨 Aviso enviado'} el ${fmtDateTime(last.createdAt)}. Tu entrenador la está revisando.` }
    : last?.status === 'rechazado' ? { c: colors.danger, t: 'Tu entrenador no encontró este pago. Revisa tu SINPE y vuelve a subir la foto.' } : null;
  const body = (
    <>
      {status ? <Text style={[type.small, { color: status.c, marginTop: spacing.sm }]}>{status.t}</Text> : null}
      <Button small={compact} icon="camera-outline" label={last?.status === 'pendiente' && last.photo ? 'Subir otra foto' : 'Subir foto del SINPE'} loading={busy} disabled={busy}
        style={{ marginTop: spacing.sm }} onPress={pick} />
    </>
  );
  if (compact) return body;
  return (
    <Card highlight>
      <Text style={type.overline}>COMPROBANTE DE PAGO</Text>
      <Text style={[type.small, { marginTop: 4 }]}>Sube la captura o la foto de tu SINPE. Solo la ven tú y tu entrenador.</Text>
      {body}
    </Card>
  );
}

/** Foto privada del comprobante, con un enlace temporal. Tocar para verla completa. */
export function ReceiptPhoto({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let on = true;
    api.receiptUrl(path).then((u) => { if (on) setUrl(u); }).catch(() => { if (on) setError(true); });
    return () => { on = false; };
  }, [path]);
  if (error) return <Text style={type.small}>No se pudo cargar la foto. Vuelve a abrir la pantalla.</Text>;
  if (!url) return <Text style={type.small}>Cargando foto…</Text>;
  return (
    <Pressable accessibilityRole="imagebutton" accessibilityLabel="Ver la foto del SINPE completa"
      onPress={async () => { try { await Linking.openURL(await api.receiptUrl(path)); } catch (e) { notify('No se pudo abrir la foto', api.errorMessage(e)); } }}>
      <Image source={{ uri: url }} resizeMode="contain" style={{ width: '100%', height: 260, borderRadius: radius.md, backgroundColor: colors.black, marginVertical: spacing.sm }} />
      <Text style={[type.small, { color: colors.gold, textAlign: 'center' }]}>Toca la foto para verla completa</Text>
    </Pressable>
  );
}

/** Suma un mes al cliente después de que el entrenador confirma que vio el pago. */
function useConfirmMonth() {
  const me = useMe();
  const db = useDb();
  const [busy, setBusy] = useState(false);
  const run = async (client: User, method: PaymentMethod, receipt?: string) => {
    const fee = db.monthlyFeeCRC;
    if (!fee) { notify('Falta el precio', 'Primero pon el precio de la mensualidad en Panel → Precios · Pagos.'); return; }
    const how = method === 'efectivo' ? 'en efectivo' : 'por SINPE';
    if (!(await confirm('Confirmar mensualidad', `¿Ya recibiste ${formatCRC(fee)} ${how} de ${client.name}? Su acceso se extiende un mes.`, 'Sí, confirmar'))) return;
    setBusy(true);
    await attempt(async () => {
      const until = await api.confirmMonth(me, client.id, { amountCRC: fee, method, reference: receipt ? `Comprobante ${receipt}` : monthlyReference(client.id) });
      notify('Mes confirmado', `${client.name.split(' ')[0]} tiene acceso hasta el ${fmtDue(until)}.`);
    });
    setBusy(false);
  };
  return { run, busy };
}

/** Panel: clientes que avisaron que pagaron su mensualidad, con la foto del SINPE. */
export function PendingMonths() {
  const me = useMe();
  const db = useDb();
  const { run, busy } = useConfirmMonth();
  const claims = (db.paymentClaims ?? []).filter((c) => c.kind === 'mensualidad' && c.status === 'pendiente').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const rows = [...new Set(claims.map((c) => c.userId))].map((id) => ({ client: db.users.find((u) => u.id === id), mine: claims.filter((c) => c.userId === id) })).filter((r) => r.client);
  if (!rows.length) return null;
  return (
    <Card highlight>
      <Text style={type.overline}>MENSUALIDADES · {rows.length}</Text>
      {rows.map(({ client, mine }) => {
        const photo = mine.find((c) => c.photo)?.photo;
        return (
          <View key={client!.id} style={{ paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border, marginTop: spacing.sm }}>
            <Text style={type.subtitle}>¿Te llegó el SINPE de {client!.name}{db.monthlyFeeCRC ? ` por ${formatCRC(db.monthlyFeeCRC)}` : ''}?</Text>
            <Text style={type.small}>Avisó el {fmtDateTime(mine[0].createdAt)}{mine[0].receipt ? ` · comprobante ${mine[0].receipt}` : ''}</Text>
            <Text style={[type.small, { color: colors.gold }]}>Referencia {monthlyReference(client!.id)}{db.monthlyFeeCRC ? ` · ${formatCRC(db.monthlyFeeCRC)}` : ''}{client!.paidUntil ? ` · vence ${fmtDue(client!.paidUntil)}` : ''}</Text>
            {photo ? <ReceiptPhoto path={photo} /> : null}
            <Text style={type.small}>Revisa tu banco antes de confirmar: la foto no es un pago.</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <Button small style={{ flex: 1 }} icon="checkmark" label="Sí, llegó" loading={busy} disabled={busy} onPress={() => run(client!, 'sinpe_movil', mine[0].receipt)} />
              <Button small variant="outline" label="No llegó" disabled={busy} onPress={async () => {
                if (await confirm('Pago no encontrado', `Se le avisará a ${client!.name} que no encontraste su pago para que suba otra foto.`, 'Avisarle', true)) {
                  await attempt(async () => { for (const c of mine) await api.rejectClaim(me, c.id); });
                }
              }} />
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/** Ficha del cliente en el panel: vencimiento, cobrar un mes o regalarlo. */
export function ClientMembershipCard({ client }: { client: User }) {
  const me = useMe();
  const { run, busy } = useConfirmMonth();
  const m = membership(client.paidUntil, useNow());
  return (
    <Card highlight>
      <Text style={type.overline}>MENSUALIDAD</Text>
      <Text style={[type.body, { marginTop: 4, color: m.state === 'vencida' ? colors.danger : colors.white }]}>
        {m.state === 'vencida' ? `Venció el ${fmtDue(client.paidUntil!)}: acceso cerrado.` : `Tiene acceso hasta el ${fmtDue(client.paidUntil!)}.`}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
        <Button small style={{ flex: 1 }} label="Pagó por SINPE" disabled={busy} onPress={() => run(client, 'sinpe_movil')} />
        <Button small style={{ flex: 1 }} variant="outline" label="En efectivo" disabled={busy} onPress={() => run(client, 'efectivo')} />
      </View>
      <Button small variant="ghost" label="Regalar un mes" disabled={busy} onPress={async () => {
        if (await confirm('Mes de cortesía', `¿Darle un mes gratis a ${client.name}?`, 'Regalar mes')) await attempt(() => api.confirmMonth(me, client.id, null), 'Mes de cortesía agregado');
      }} />
    </Card>
  );
}

/** Precio de la mensualidad: lo define el entrenador. */
export function MonthlyFeeCard() {
  const me = useMe();
  const db = useDb();
  const [text, setText] = useState<string | null>(null);
  const fee = db.monthlyFeeCRC ?? null;
  const value = text ?? (fee ? String(fee) : '');
  const parsed = parseCRC(value);
  return (
    <Card highlight>
      <Text style={type.overline}>MENSUALIDAD</Text>
      <Text style={{ color: colors.gold, fontSize: 28, fontWeight: '900' }}>{fee ? formatCRC(fee) : 'Sin definir'}</Text>
      <Text style={[type.small, { marginBottom: spacing.md }]}>Lo que paga cada cliente por mes. El primer pago, al crear la cuenta, es de ₡2.500 e incluye el primer mes.</Text>
      <Field label="Precio por mes (₡ CRC)" keyboardType="number-pad" value={value} onChangeText={setText} hint={parsed ? formatCRC(parsed) : undefined} />
      <Button small label="Guardar mensualidad" disabled={!parsed || parsed === fee} onPress={async () => {
        if (parsed && await attempt(() => api.setMonthlyFee(me, parsed), 'Mensualidad guardada')) setText(null);
      }} />
    </Card>
  );
}
