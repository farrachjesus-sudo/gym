import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Badge, Button, Card, Chip, Empty, Field, Header, Screen, SectionTitle, Segmented, ToggleRow } from '../../../components/ui';
import { attempt, confirm } from '../../../components/feedback';
import { useMe } from '../../../context/AuthContext';
import * as api from '../../../data/api';
import { useDb } from '../../../data/store';
import { AREA_LABEL, type Area, type Modality, type TrainingSession } from '../../../domain/models';
import { activeBookings, clampCapacity, GROUP_MAX_CAPACITY, seatsLeft } from '../../../domain/rules';
import { colors, spacing, type } from '../../../theme';
import { pad, parseLocal, ymd } from '../../../utils/dates';

const AREAS = Object.keys(AREA_LABEL) as Area[];

export default function SesionEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const db = useDb();
  const existing = db.sessions.find((s) => s.id === id);
  const start = existing ? new Date(existing.startsAt) : (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(18, 0, 0, 0); return d; })();
  const [s, setS] = useState<TrainingSession>(existing ?? {
    id: api.newId(), title: 'Boxeo técnico', modality: 'grupo', area: 'boxeo', startsAt: start.toISOString(), durationMin: 60,
    capacity: GROUP_MAX_CAPACITY, location: 'FARRACH PERFORMANCE', notes: '', cancelled: false,
  });
  const [date, setDate] = useState(ymd(start));
  const [time, setTime] = useState(`${pad(start.getHours())}:${pad(start.getMinutes())}`);
  const [repeat, setRepeat] = useState(false);
  const [weeks, setWeeks] = useState('4');
  const clients = db.users.filter((u) => u.role === 'client' && u.status === 'active');
  const bookings = existing ? db.bookings.filter((b) => b.sessionId === existing.id && b.status !== 'cancelada') : [];

  const save = async () => {
    const iso = parseLocal(date, time);
    const ok = await attempt(async () => {
      if (!iso) throw new api.AppError('Fecha (AAAA-MM-DD) u hora (HH:MM) no válida.');
      await api.upsertSession(me, { ...s, startsAt: iso });
      if (!existing && repeat) {
        const n = Math.min(12, Math.max(1, Number(weeks) || 1));
        for (let w = 1; w < n; w++) {
          const d = new Date(iso); d.setDate(d.getDate() + 7 * w);
          await api.upsertSession(me, { ...s, id: api.newId(), startsAt: d.toISOString(), clientId: s.modality === 'personal' ? s.clientId : undefined });
        }
      }
    }, existing ? 'Sesión actualizada' : 'Sesión creada');
    if (ok && !existing) router.back();
  };

  return (
    <Screen>
      <Header overline={existing ? 'SESIÓN' : 'NUEVA SESIÓN'} title={s.title} />
      {existing ? (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
          <Badge label={`${activeBookings(existing.id, db.bookings).length}/${clampCapacity(existing.modality, existing.capacity)} reservadas`} />
          {existing.cancelled ? <Badge label="Cancelada" tone="danger" /> : <Badge label={`${seatsLeft(existing, db.bookings)} libres`} tone="success" />}
        </View>
      ) : null}
      <Field label="Título" value={s.title} onChangeText={(v) => setS({ ...s, title: v })} />
      <Segmented<Modality> label="Modalidad" value={s.modality} onChange={(v) => setS({ ...s, modality: v, capacity: v === 'personal' ? 1 : GROUP_MAX_CAPACITY })}
        options={[{ value: 'personal', label: 'Personal 1:1' }, { value: 'grupo', label: 'Grupo reducido' }]} />
      <Segmented<Area> label="Área" value={s.area} onChange={(v) => setS({ ...s, area: v })}
        options={AREAS.map((a) => ({ value: a, label: a === 'preparacion' ? 'Prep.' : a[0].toUpperCase() + a.slice(1) }))} />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}><Field label="Fecha (AAAA-MM-DD)" value={date} onChangeText={setDate} /></View>
        <View style={{ flex: 1 }}><Field label="Hora (HH:MM)" value={time} onChangeText={setTime} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}><Field label="Duración (min)" keyboardType="number-pad" value={String(s.durationMin)} onChangeText={(v) => setS({ ...s, durationMin: Number(v.replace(/\D/g, '')) || 0 })} /></View>
        <View style={{ flex: 1 }}>
          <Field label={`Plazas (máx. ${s.modality === 'grupo' ? GROUP_MAX_CAPACITY : 1})`} keyboardType="number-pad" value={String(s.capacity)} editable={s.modality === 'grupo'}
            onChangeText={(v) => setS({ ...s, capacity: clampCapacity(s.modality, Number(v.replace(/\D/g, '')) || 1) })} />
        </View>
      </View>
      <Field label="Lugar" value={s.location} onChangeText={(v) => setS({ ...s, location: v })} />
      <Field label="Notas" value={s.notes} onChangeText={(v) => setS({ ...s, notes: v })} />
      {s.modality === 'personal' && !existing ? (
        <>
          <Text style={[type.overline, { marginBottom: 6 }]}>CLIENTE (OPCIONAL)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {clients.map((c) => <Chip key={c.id} label={c.name} active={s.clientId === c.id} onPress={() => setS({ ...s, clientId: s.clientId === c.id ? undefined : c.id })} />)}
          </View>
        </>
      ) : null}
      {!existing ? (
        <Card>
          <ToggleRow label="Repetir semanalmente" value={repeat} onChange={setRepeat} />
          {repeat ? <Field label="Número de semanas (máx. 12)" keyboardType="number-pad" value={weeks} onChangeText={setWeeks} /> : null}
        </Card>
      ) : null}
      <Button label={existing ? 'Guardar cambios' : 'Crear sesión'} icon="save-outline" onPress={save} />

      {existing ? (
        <>
          <SectionTitle overline="RESERVAS Y ASISTENCIA" title={`${bookings.length} participante(s)`} />
          {bookings.length ? bookings.map((b) => {
            const c = db.users.find((u) => u.id === b.clientId);
            return (
              <Card key={b.id}>
                <Text style={type.subtitle}>{c?.name ?? 'Cliente'}</Text>
                <Text style={[type.small, { marginBottom: 8 }]}>Estado: {b.status === 'asistio' ? 'Asistió' : b.status === 'no_asistio' ? 'No asistió' : 'Reservada'}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button small style={{ flex: 1 }} variant={b.status === 'asistio' ? 'gold' : 'outline'} label="Asistió" onPress={() => attempt(() => api.setAttendance(me, b.id, 'asistio'))} />
                  <Button small style={{ flex: 1 }} variant={b.status === 'no_asistio' ? 'danger' : 'outline'} label="No asistió" onPress={() => attempt(() => api.setAttendance(me, b.id, 'no_asistio'))} />
                  <Button small variant="ghost" label="Quitar" onPress={() => attempt(() => api.cancelBooking(me, b.id))} />
                </View>
              </Card>
            );
          }) : <Empty title="Sin reservas todavía" />}
          {!existing.cancelled && seatsLeft(existing, db.bookings) > 0 ? (
            <>
              <Text style={[type.overline, { marginTop: spacing.md, marginBottom: 6 }]}>AÑADIR CLIENTE</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {clients.filter((c) => !bookings.some((b) => b.clientId === c.id)).map((c) => (
                  <Chip key={c.id} label={`+ ${c.name}`} onPress={() => attempt(() => api.adminBook(me, existing.id, c.id))} />
                ))}
              </View>
            </>
          ) : null}
          {!existing.cancelled ? (
            <Button variant="danger" label="Cancelar sesión" style={{ marginTop: spacing.xl }}
              onPress={async () => { if (await confirm('Cancelar sesión', 'Se cancelarán todas las reservas.', 'Cancelar sesión', true)) attempt(() => api.cancelSession(me, existing.id)); }} />
          ) : <Text style={[type.small, { color: colors.danger, marginTop: spacing.lg }]}>Sesión cancelada.</Text>}
        </>
      ) : null}
    </Screen>
  );
}
