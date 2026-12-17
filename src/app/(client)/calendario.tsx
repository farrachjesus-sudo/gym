import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Badge, Button, Card, Empty, SectionTitle, Screen } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { AREA_LABEL, MODALITY_LABEL } from '../../domain/models';
import { canBook, seatsLeft, clampCapacity } from '../../domain/rules';
import { colors, radius, spacing, type } from '../../theme';
import { dayShort, fmtDateTime, fmtTime, sameDay } from '../../utils/dates';
import { useNow } from '../../hooks/useNow';

export default function Calendario() {
  const me = useMe();
  const db = useDb();
  const now = useNow();
  const [day, setDay] = useState(() => new Date());
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  const sessions = api.scoped.sessions(db, me).filter((s) => sameDay(new Date(s.startsAt), day)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const myBookings = api.scoped.bookings(db, me);
  const upcoming = myBookings.filter((b) => b.status === 'reservada')
    .map((b) => ({ b, s: db.sessions.find((s) => s.id === b.sessionId) }))
    .filter((x): x is { b: typeof x.b; s: NonNullable<typeof x.s> } => !!x.s && new Date(x.s.startsAt).getTime() > now)
    .sort((a, b) => a.s.startsAt.localeCompare(b.s.startsAt));

  return (
    <Screen>
      <Text style={type.overline}>CALENDARIO</Text>
      <Text style={[type.title, { marginBottom: spacing.lg }]}>Reservas</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.lg }}>
        {days.map((d) => {
          const active = sameDay(d, day);
          const has = api.scoped.sessions(db, me).some((s) => sameDay(new Date(s.startsAt), d));
          return (
            <Pressable key={d.toISOString()} onPress={() => setDay(d)}
              style={{ width: 54, paddingVertical: 10, marginRight: 8, borderRadius: radius.md, alignItems: 'center', backgroundColor: active ? colors.gold : colors.graphite, borderWidth: 1, borderColor: active ? colors.gold : colors.border }}>
              <Text style={{ color: active ? colors.black : colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>{dayShort(d)}</Text>
              <Text style={{ color: active ? colors.black : colors.white, fontSize: 20, fontWeight: '800' }}>{d.getDate()}</Text>
              <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 3, backgroundColor: has ? (active ? colors.black : colors.gold) : 'transparent' }} />
            </Pressable>
          );
        })}
      </ScrollView>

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
              <Badge label={s.cancelled ? 'Cancelada' : left > 0 ? `${left}/${clampCapacity(s.modality, s.capacity)} plazas` : 'Completa'} tone={left > 0 ? 'gold' : 'danger'} />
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
      }) : <Card><Empty icon="calendar-outline" title="No hay sesiones este día" text="Elige otro día o consulta a tu entrenador." /></Card>}

      <SectionTitle overline="MIS RESERVAS" title="Próximas" />
      {upcoming.length ? upcoming.map(({ b, s }) => (
        <Card key={b.id}><Text style={type.subtitle}>{s.title}</Text><Text style={type.small}>{fmtDateTime(s.startsAt)}</Text></Card>
      )) : <Empty title="Sin reservas próximas" />}
    </Screen>
  );
}
