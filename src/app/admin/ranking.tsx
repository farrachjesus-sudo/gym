import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Empty, Header, Screen, SectionTitle, Stat } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { monthKey, monthLabel, monthlyRanking, POINTS, shiftMonth, shortName, type RankingRow } from '../../domain/ranking';
import { colors, radius, spacing, type } from '../../theme';

const MEDAL = ['#C9A66B', '#C0C0C0', '#B87333'];
const PLACE = ['1.er lugar', '2.º lugar', '3.er lugar'];

function Podium({ row, i }: { row?: RankingRow; i: number }) {
  const h = [150, 120, 100][i];
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
      <Ionicons name="trophy" size={i === 0 ? 34 : 26} color={MEDAL[i]} />
      <Text style={[type.subtitle, { textAlign: 'center', marginTop: 4 }]} numberOfLines={2}>{row ? shortName(row.name) : '—'}</Text>
      <Text style={[type.small, { color: MEDAL[i], fontWeight: '800' }]}>{row ? `${row.points} pts` : ''}</Text>
      <View style={{ height: h, alignSelf: 'stretch', marginTop: 6, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md, backgroundColor: i === 0 ? colors.goldSoft : colors.surface, borderWidth: 1, borderColor: MEDAL[i], alignItems: 'center', paddingTop: 10 }}>
        <Text style={{ color: MEDAL[i], fontSize: 30, fontWeight: '900' }}>{i + 1}</Text>
        <Text style={[type.small, { color: MEDAL[i] }]}>{PLACE[i]}</Text>
      </View>
    </View>
  );
}

/** Ranking mensual de esfuerzo: 1.º, 2.º y 3.er lugar de cada mes, y la tabla completa. Solo el administrador la ve. */
export default function Ranking() {
  const me = useMe();
  const db = useDb();
  const current = monthKey(new Date());
  const [month, setMonth] = useState(current);
  const clients = useMemo(() => db.users.filter((u) => u.role === 'client' && u.status === 'active'), [db.users]);
  const rows = useMemo(() => monthlyRanking({ month, clients, sessions: db.sessions, bookings: db.bookings, logs: db.workoutLogs, measurements: db.measurements }),
    [month, clients, db.sessions, db.bookings, db.workoutLogs, db.measurements]);
  const withPoints = rows.filter((r) => r.points > 0);
  const top = withPoints.slice(0, 3);
  const totalClients = db.users.filter((u) => u.role === 'client').length;

  const announce = async () => {
    if (!top.length) return;
    const lines = top.map((r) => `${r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : '🥉'} ${r.place}.º ${shortName(r.name)} · ${r.points} pts`);
    const text = `🏆 RANKING FARRACH PERFORMANCE · ${monthLabel(month).toUpperCase()}\n${lines.join('\n')}\n¡Felicidades por su esfuerzo! El próximo mes puede ser el tuyo.`;
    if (await confirm('Anunciar el podio', `Se enviará a todos tus clientes con el nombre y la inicial del apellido:\n\n${text}`, 'Enviar')) {
      await attempt(() => api.sendMessage(me, 'all', text), 'Podio anunciado');
    }
  };

  return (
    <Screen>
      <Header overline="ESFUERZO DEL MES" title="Ranking" />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Stat label="Clientes activos" value={clients.length} icon="people-outline" />
        <Stat label="Clientes en total" value={totalClients} icon="person-add-outline" />
        <Stat label="Con puntos" value={withPoints.length} icon="flame-outline" />
      </View>

      <Card style={{ marginTop: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Mes anterior" onPress={() => setMonth(shiftMonth(month, -1))} style={{ padding: 8 }}>
            <Ionicons name="chevron-back" size={22} color={colors.gold} />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Text style={type.overline}>{month === current ? 'MES EN CURSO' : 'MES CERRADO'}</Text>
            <Text style={[type.subtitle, { textTransform: 'capitalize' }]}>{monthLabel(month)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Mes siguiente" disabled={month >= current} onPress={() => setMonth(shiftMonth(month, 1))} style={{ padding: 8, opacity: month >= current ? 0.3 : 1 }}>
            <Ionicons name="chevron-forward" size={22} color={colors.gold} />
          </Pressable>
        </View>
      </Card>

      {top.length ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginVertical: spacing.lg }}>
            <Podium row={top[1]} i={1} />
            <Podium row={top[0]} i={0} />
            <Podium row={top[2]} i={2} />
          </View>
          <Button icon="megaphone-outline" variant="outline" label="Anunciar el podio a los clientes" onPress={announce} />
        </>
      ) : <Empty icon="trophy-outline" title="Aún sin puntos este mes" text="Los puntos llegan con asistencias, entrenamientos completados, series registradas y medidas." />}

      <SectionTitle overline="TABLA" title="Todos los clientes" />
      <Card style={{ paddingHorizontal: spacing.sm }}>
        <View style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: colors.border }}>
          {['#', 'Cliente', 'Asist.', 'Días', 'Series', 'Pts'].map((h, i) => (
            <Text key={h} style={[type.small, { fontWeight: '800', width: i === 0 ? 28 : i === 1 ? undefined : 46, flex: i === 1 ? 1 : undefined, textAlign: i > 1 ? 'right' : 'left' }]}>{h}</Text>
          ))}
        </View>
        {rows.length ? rows.map((r) => (
          <View key={r.clientId} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border }}>
            <Text style={{ width: 28, color: r.points > 0 && r.place <= 3 ? MEDAL[r.place - 1] : colors.textMuted, fontWeight: '900' }}>{r.place}</Text>
            <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>{r.name}</Text>
            <Text style={[type.small, { width: 46, textAlign: 'right' }]}>{r.attendances}</Text>
            <Text style={[type.small, { width: 46, textAlign: 'right' }]}>{r.workoutDays}</Text>
            <Text style={[type.small, { width: 46, textAlign: 'right' }]}>{r.sets}</Text>
            <Text style={{ width: 46, textAlign: 'right', color: colors.gold, fontWeight: '900' }}>{r.points}</Text>
          </View>
        )) : <Text style={[type.small, { paddingVertical: spacing.md }]}>Todavía no tienes clientes activos.</Text>}
      </Card>

      <SectionTitle overline="CÓMO SE GANAN PUNTOS" title="Regla del ranking" />
      <Card>
        {[
          `${POINTS.attendance} pts por cada sesión a la que asiste (la marcas tú en Sesiones).`,
          `${POINTS.workoutDay} pts por cada día con un entrenamiento completado.`,
          `${POINTS.set} pt por cada serie registrada, hasta ${POINTS.maxSetsPerDay} por día.`,
          `${POINTS.measurementDay} pts por registrar medidas, hasta ${POINTS.maxMeasurementDays} veces al mes.`,
          'Desempate: más asistencias y luego más días entrenados. Cada mes empieza de cero (hora de Costa Rica).',
        ].map((t) => <Text key={t} style={[type.body, { marginTop: 6 }]}>• {t}</Text>)}
        <Text style={[type.small, { marginTop: spacing.sm }]}>Cada cliente ve solo su propio lugar y sus puntos, nunca los de los demás.</Text>
      </Card>
    </Screen>
  );
}
