import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, Empty, SectionTitle, Screen } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { AREA_LABEL, MODALITY_LABEL } from '../../domain/models';
import { canBook, seatsLeft, clampCapacity } from '../../domain/rules';
import { colors, radius, spacing, type } from '../../theme';
import { dayShort, fmtDate, fmtDateTime, fmtTime, monthGrid, monthTitle, sameDay, ymd } from '../../utils/dates';
import { useNow } from '../../hooks/useNow';

export default function Calendario() {
  const me = useMe();
  const db = useDb();
  const now = useNow();
  const [day, setDay] = useState(() => new Date());
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const move = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const sessions = api.scoped.sessions(db, me).filter((s) => sameDay(new Date(s.startsAt), day)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const myBookings = api.scoped.bookings(db, me);
  const upcoming = myBookings.filter((b) => b.status === 'reservada')
    .map((b) => ({ b, s: db.sessions.find((s) => s.id === b.sessionId) }))
    .filter((x): x is { b: typeof x.b; s: NonNullable<typeof x.s> } => !!x.s && new Date(x.s.startsAt).getTime() > now)
    .sort((a, b) => a.s.startsAt.localeCompare(b.s.startsAt));

  const logs = api.scoped.logs(db, me).filter((l) => l.completed);
  const active = new Set(myBookings.filter((b) => b.status !== 'cancelada').map((b) => b.sessionId));
  const all = api.scoped.sessions(db, me);
  const booked = new Set(all.filter((s) => active.has(s.id)).map((s) => ymd(new Date(s.startsAt))));
  const open = new Set(all.filter((s) => !active.has(s.id) && new Date(s.startsAt).getTime() > now).map((s) => ymd(new Date(s.startsAt))));
  const trained = new Set(logs.map((l) => ymd(new Date(l.date))));
  // Día de Costa Rica, igual que en «Mi mensualidad».
  const dueKey = me.paidUntil ? new Date(new Date(me.paidUntil).getTime() - 6 * 3600e3).toISOString().slice(0, 10) : '';

  return (
    <Screen>
      <Text style={type.overline}>CALENDARIO</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mes anterior" onPress={() => move(-1)} hitSlop={8} style={{ padding: 8 }}><Ionicons name="chevron-back" size={24} color={colors.gold} /></Pressable>
        <Text style={type.title}>{monthTitle(month)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Mes siguiente" onPress={() => move(1)} hitSlop={8} style={{ padding: 8 }}><Ionicons name="chevron-forward" size={24} color={colors.gold} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((d) => <Text key={d} style={[type.small, { flex: 1, textAlign: 'center', fontWeight: '800' }]}>{d}</Text>)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm }}>
        {monthGrid(month.getFullYear(), month.getMonth()).map((d, i) => {
          if (!d) return <View key={i} style={{ width: `${100 / 7}%`, height: 50 }} />;
          const key = ymd(d);
          const active = sameDay(d, day);
          const dots = [booked.has(key) ? colors.gold : '', open.has(key) ? colors.white : '', trained.has(key) ? colors.success : '', key === dueKey ? colors.danger : ''].filter(Boolean);
          return (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${d.getDate()} de ${monthTitle(d)}`} accessibilityState={{ selected: active }} onPress={() => setDay(d)}
              style={{ width: `${100 / 7}%`, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: active ? colors.goldSoft : 'transparent', borderWidth: active || sameDay(d, new Date(now)) ? 1 : 0, borderColor: active ? colors.gold : colors.border }}>
              <Text style={{ color: active ? colors.gold : colors.white, fontSize: 16, fontWeight: '700' }}>{d.getDate()}</Text>
              <View style={{ flexDirection: 'row', gap: 3, height: 6, marginTop: 3 }}>{dots.map((c) => <View key={c} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />)}</View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: 4, marginBottom: spacing.lg }}>
        {([['Reservaste', colors.gold], ['Hay sesión', colors.white], ['Entrenaste', colors.success], ['Vence tu mes', colors.danger]] as const).map(([l, c]) => (
          <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} /><Text style={type.small}>{l}</Text></View>
        ))}
      </View>

      <SectionTitle title={`${dayShort(day)} ${fmtDate(day.toISOString())}`} />
      {ymd(day) === dueKey ? (
        <Card highlight onPress={() => router.push('/mensualidad')}><Text style={type.subtitle}>Vence tu mensualidad</Text><Text style={type.small}>Toca para pagar y subir la foto del SINPE.</Text></Card>
      ) : null}
      {logs.filter((l) => sameDay(new Date(l.date), day)).map((l) => (
        <Card key={l.id}><Text style={type.subtitle}>✅ {l.title}</Text><Text style={type.small}>{l.entries.reduce((n, e) => n + e.sets.length, 0)} series{l.durationSec ? ` · ${Math.round(l.durationSec / 60)} min` : ''}</Text></Card>
      ))}
      {sessions.length ? sessions.map((s) => {
        const mine = myBookings.find((b) => b.sessionId === s.id && b.status !== 'cancelada');
        const left = seatsLeft(s, db.bookings);
        const check = canBook(s, me, db.bookings, now);
        return (
          <Card key={s.id} highlight={!!mine}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.gold, fontSize: 22, fontWeight: '800' }}>{fmtTime(s.startsAt)}</Text>
                <Text style={[type.subtitle, { marginTop: 2 }]}>{s.title}</Text>
                <Text style={type.small}>{AREA_LABEL[s.area]} · {MODALITY_LABEL[s.modality]} · {s.durationMin} min</Text>
                {s.location ? <Text style={type.small}>{s.location}</Text> : null}
              </View>
              <Badge label={s.cancelled ? 'Cancelada' : left > 0 ? `Quedan ${left} de ${clampCapacity(s.modality, s.capacity)}` : 'Completa'} tone={left > 0 ? 'gold' : 'danger'} />
            </View>
            <View style={{ marginTop: spacing.md }}>
              {mine ? (
                <Button small variant="danger" label={mine.status === 'asistio' ? 'Asististe' : 'Cancelar reserva'} disabled={mine.status !== 'reservada'}
                  onPress={async () => { if (await confirm('Cancelar reserva', `¿Cancelar tu reserva de ${s.title}?`, 'Cancelar reserva', true)) attempt(() => api.cancelBooking(me, mine.id)); }} />
              ) : (
                <Button small label={check.ok ? 'Reservar plaza' : check.reason} disabled={!check.ok}
                  onPress={() => attempt(() => api.bookSession(me, s.id), 'Reserva confirmada')} />
              )}
            </View>
          </Card>
        );
      }) : <Card><Empty icon="calendar-outline" title="No hay sesiones este día" text="Elige un día con punto blanco para reservar." /></Card>}

      <SectionTitle overline="MIS RESERVAS" title="Próximas" />
      {upcoming.length ? upcoming.map(({ b, s }) => (
        <Card key={b.id}><Text style={type.subtitle}>{s.title}</Text><Text style={type.small}>{fmtDateTime(s.startsAt)}</Text></Card>
      )) : <Empty title="Sin reservas próximas" />}
    </Screen>
  );
}
