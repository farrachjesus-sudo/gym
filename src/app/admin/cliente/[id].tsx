import { shownEmail } from '../../../domain/rules';
import { StreakBadge } from '../../../components/StreakCard';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Badge, Button, Card, Empty, Field, Header, ListRow, Screen, SectionTitle, Segmented } from '../../../components/ui';
import { attempt, confirm, notify } from '../../../components/feedback';
import { PaymentForm } from '../../../components/PaymentForm';
import { PaymentList } from '../../../components/PaymentList';
import { ClientMembershipCard } from '../../../components/Membership';
import { useMe } from '../../../context/AuthContext';
import * as api from '../../../data/api';
import { useDb } from '../../../data/store';
import { AREA_LABEL, MODALITY_LABEL } from '../../../domain/models';
import { colors, spacing, type } from '../../../theme';
import { fmtDate, fmtDateTime } from '../../../utils/dates';
import { useNow } from '../../../hooks/useNow';

type Tab = 'perfil' | 'rutinas' | 'progreso' | 'reservas' | 'pagos';

export default function ClienteDetalle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const db = useDb();
  const now = useNow();
  const c = db.users.find((u) => u.id === id && u.role === 'client');
  const [tab, setTab] = useState<Tab>('perfil');
  const [msg, setMsg] = useState('');
  const [showPay, setShowPay] = useState(false);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ name: c?.name ?? '', phone: c?.phone ?? '', goal: c?.profile?.goal ?? '', relevantInfo: c?.profile?.relevantInfo ?? '' });
  if (!c) return <Screen><Header title="Cliente" /><Empty title="No encontrado" /></Screen>;

  const logs = db.workoutLogs.filter((l) => l.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const ms = db.measurements.filter((m) => m.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const bookings = db.bookings.filter((b) => b.clientId === c.id).map((b) => ({ b, s: db.sessions.find((s) => s.id === b.sessionId) })).filter((x) => x.s).sort((a, b) => b.s!.startsAt.localeCompare(a.s!.startsAt));
  const enrollment = db.enrollments.find((e) => e.userId === c.id);
  const payments = db.payments.filter((p) => p.clientId === c.id || (enrollment && p.enrollmentId === enrollment.id)).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const attended = bookings.filter((x) => x.b.status === 'asistio').length;
  const past = bookings.filter((x) => new Date(x.s!.startsAt).getTime() < now && x.b.status !== 'cancelada').length;

  const toggleStatus = async () => {
    const suspend = c.status === 'active';
    if (await confirm(suspend ? 'Suspender cuenta' : 'Activar cuenta', suspend ? `${c.name} no podrá ingresar hasta reactivarla.` : `${c.name} podrá volver a ingresar.`, suspend ? 'Suspender' : 'Activar', suspend)) {
      attempt(() => api.setClientStatus(me, c.id, suspend ? 'suspended' : 'active'));
    }
  };
  const resetPw = async () => {
    const remote = api.MODE === 'remote';
    if (!(await confirm(remote ? 'Código para restablecer' : 'Nueva contraseña temporal',
      remote ? 'El cliente podrá crear una contraseña nueva con este código durante 24 horas.' : 'La contraseña actual dejará de funcionar.', 'Generar'))) return;
    try {
      const r = await api.resetClientPassword(me, c.id);
      notify(r.secretKind === 'reset_code' ? 'Código para restablecer' : 'Contraseña temporal', r.secretKind === 'reset_code'
        ? `${r.secret}\n\nEntrégalo por un canal privado. El cliente abre la app → Ingresar → "Tengo un código para restablecer". Vence en 24 horas.`
        : `${r.secret}\n\nEntrégala por un canal privado. El cliente deberá cambiarla al ingresar.`);
    }
    catch (e) { notify('Error', api.errorMessage(e)); }
  };

  return (
    <Screen>
      <Header overline="CLIENTE" title={c.name} />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md, flexWrap: 'wrap' }}>
        <Badge label={c.status === 'active' ? 'Activa' : 'Suspendida'} tone={c.status === 'active' ? 'success' : 'danger'} />
        {c.profile ? <Badge label={MODALITY_LABEL[c.profile.modality]} tone="muted" /> : null}
        <Badge label={`Asistencia ${attended}/${past}`} tone="gold" />
        <StreakBadge clientId={c.id} />
      </View>
      {c.status === 'active' && c.paidUntil ? <ClientMembershipCard client={c} /> : null}
      <Segmented<Tab> value={tab} onChange={setTab} options={[
        { value: 'perfil', label: 'Perfil' }, { value: 'rutinas', label: 'Rutinas' }, { value: 'progreso', label: 'Progreso' },
        { value: 'reservas', label: 'Asist.' }, { value: 'pagos', label: 'Pagos' },
      ]} />

      {tab === 'perfil' ? (
        <>
          {edit ? (
            <Card highlight>
              <Field label="Nombre" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
              <Field label="Teléfono" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} />
              <Field label="Objetivo" value={form.goal} onChangeText={(v) => setForm({ ...form, goal: v })} multiline />
              <Field label="Información relevante" value={form.relevantInfo} onChangeText={(v) => setForm({ ...form, relevantInfo: v })} multiline />
              <Button label="Guardar" onPress={async () => { if (await attempt(() => api.updateClient(me, c.id, { name: form.name, phone: form.phone, profile: { goal: form.goal, relevantInfo: form.relevantInfo } }))) setEdit(false); }} />
            </Card>
          ) : (
            <Card>
              {c.partnerUsername ? <Text style={[type.body, { color: colors.gold, fontWeight: '800' }]}>Entrenan 2 personas: @{c.username} y @{c.partnerUsername}</Text> : null}
              <Text style={type.body}>{shownEmail(c.email) || 'Sin correo'}</Text>
              <Text style={type.body}>{c.phone}</Text>
              <Text style={[type.small, { marginTop: 8 }]}>Objetivo: <Text style={{ color: colors.white }}>{c.profile?.goal || '—'}</Text></Text>
              <Text style={type.small}>Condición física: <Text style={{ color: colors.white }}>{c.profile?.experience || '—'}</Text></Text>
              <Text style={type.small}>Lesiones o información relevante: <Text style={{ color: colors.white }}>{c.profile?.relevantInfo || '—'}</Text></Text>
              <Text style={type.small}>Cliente desde {fmtDate(c.createdAt)}{enrollment?.confirmationCode ? ` · ${enrollment.confirmationCode}` : ''}</Text>
              <Button small variant="ghost" icon="create-outline" label="Editar" onPress={() => setEdit(true)} />
            </Card>
          )}
          <Card>
            <Text style={[type.overline, { marginBottom: 8 }]}>MENSAJE DIRECTO</Text>
            <Field label="Mensaje" value={msg} onChangeText={setMsg} multiline />
            <Button small label="Enviar" icon="send" onPress={async () => { if (await attempt(() => api.sendMessage(me, c.id, msg), 'Mensaje enviado')) setMsg(''); }} />
          </Card>
          <View style={{ gap: spacing.sm }}>
            <Button variant={c.status === 'active' ? 'danger' : 'gold'} label={c.status === 'active' ? 'Suspender cuenta' : 'Activar cuenta'} onPress={toggleStatus} />
            <Button variant="outline" label={api.MODE === 'remote' ? 'Código para restablecer contraseña' : 'Generar contraseña temporal'} onPress={resetPw} />
            <Button variant="ghost" label="Eliminar cliente y sus datos" onPress={async () => {
              if (await confirm('Eliminar cliente', `Se borrarán el perfil, entrenamientos, medidas, reservas y mensajes de ${c.name}. Los pagos se conservan anonimizados.`, 'Eliminar', true)
                && await attempt(() => api.adminDeleteClient(me, c.id))) router.replace('/admin/clientes');
            }} />
          </View>
        </>
      ) : null}

      {tab === 'rutinas' ? (
        <>
          <Text style={[type.small, { marginBottom: spacing.md }]}>Toca una rutina para asignarla o retirarla.</Text>
          {db.routines.map((r) => {
            const assigned = r.clientIds.includes(c.id);
            return (
              <ListRow key={r.id} icon={assigned ? 'checkmark-circle' : 'ellipse-outline'} title={r.name} subtitle={`${AREA_LABEL[r.area]} · ${r.items.length} ejercicios`}
                right={<Button small variant="ghost" label="Editar" onPress={() => router.push(`/admin/rutina/${r.id}`)} />}
                onPress={() => attempt(() => api.upsertRoutine(me, { ...r, clientIds: assigned ? r.clientIds.filter((x) => x !== c.id) : [...r.clientIds, c.id] }))} />
            );
          })}
          <Button variant="outline" icon="add" label="Nueva rutina para este cliente" style={{ marginTop: spacing.md }} onPress={() => router.push({ pathname: '/admin/rutina/[id]', params: { id: 'nueva', cliente: c.id } })} />
        </>
      ) : null}

      {tab === 'progreso' ? (
        <>
          <SectionTitle title="Entrenamientos" />
          {logs.length ? logs.slice(0, 20).map((l) => (
            <ListRow key={l.id} icon="checkmark-done-outline" title={l.title} subtitle={`${fmtDate(l.date)} · ${l.entries.map((e) => `${db.exercises.find((x) => x.id === e.exerciseId)?.name ?? ''}: ${e.sets.map((s) => `${s.reps}×${s.loadKg}kg`).join(', ')}`).join(' | ') || 'Intervalos'}${l.rpe ? ` · esfuerzo ${l.rpe}/10` : ''}${l.notes ? ` · “${l.notes}”` : ''}`} />
          )) : <Empty title="Sin registros" />}
          <SectionTitle title="Medidas" />
          {ms.length ? ms.map((m) => (
            <ListRow key={m.id} icon="body-outline" title={fmtDate(m.date)} subtitle={[m.weightKg && `${m.weightKg} kg`, m.bodyFatPct && `${m.bodyFatPct}% grasa`, m.waistCm && `cintura ${m.waistCm} cm`, m.notes].filter(Boolean).join(' · ')} />
          )) : <Empty title="Sin medidas" />}
        </>
      ) : null}

      {tab === 'reservas' ? (
        bookings.length ? bookings.map(({ b, s }) => (
          <ListRow key={b.id} icon="calendar-outline" title={s!.title} subtitle={`${fmtDateTime(s!.startsAt)} · ${b.status.replace('_', ' ')}`} onPress={() => router.push(`/admin/sesion/${s!.id}`)} />
        )) : <Empty title="Sin reservas" />
      ) : null}

      {tab === 'pagos' ? (
        <>
          <Button variant="outline" icon="cash-outline" label={showPay ? 'Ocultar' : 'Registrar pago'} onPress={() => setShowPay(!showPay)} style={{ marginBottom: spacing.md }} />
          {showPay ? <PaymentForm clientId={c.id} payerName={c.name} defaultConcept="sesion" onDone={() => setShowPay(false)} /> : null}
          <PaymentList payments={payments} />
        </>
      ) : null}
    </Screen>
  );
}
