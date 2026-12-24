import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from './ui';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { monthKey, monthLabel } from '../domain/ranking';
import { colors, radius, spacing, type } from '../theme';

const MEDAL = ['#C9A66B', '#C0C0C0', '#B87333'];
const PLACE = ['1.er lugar', '2.º lugar', '3.er lugar'];
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Podio del mes para los clientes: 1.º, 2.º y 3.er lugar con lo logrado (nombre e inicial del apellido). */
export function Podium() {
  const db = useDb();
  const month = monthKey(new Date());
  const [rows, setRows] = useState<api.PodiumRow[] | null>(null);
  const deps = `${db.workoutLogs.length}|${db.measurements.length}|${db.bookings.map((b) => b.status).join('')}`;
  useEffect(() => {
    let alive = true;
    api.monthlyPodium(month).then((r) => { if (alive) setRows(r); }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [month, deps]);
  if (rows === null) return null;
  const byPlace = [1, 2, 3].map((p) => rows.filter((r) => r.place === p));
  return (
    <Card highlight>
      <Text style={type.overline}>PODIO DE {monthLabel(month).toUpperCase()}</Text>
      {rows.length ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.md }}>
            {[1, 0, 2].map((i) => {
              const r = byPlace[i];
              return (
                <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                  <Ionicons name="trophy" size={i === 0 ? 30 : 24} color={MEDAL[i]} />
                  <Text style={[type.subtitle, { textAlign: 'center', marginTop: 2 }]} numberOfLines={2}>{r.length ? r.map((x) => x.name).join(' · ') : '—'}</Text>
                  <Text style={[type.small, { color: MEDAL[i], fontWeight: '800' }]}>{r.length ? pl(r[0].points, 'punto', 'puntos') : ''}</Text>
                  <View style={{ height: [110, 84, 70][i], alignSelf: 'stretch', marginTop: 6, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md, borderWidth: 1, borderColor: MEDAL[i], backgroundColor: i === 0 ? colors.goldSoft : colors.surface, alignItems: 'center', paddingTop: 8 }}>
                    <Text style={{ color: MEDAL[i], fontSize: 26, fontWeight: '900' }}>{i + 1}</Text>
                    <Text style={[type.small, { color: MEDAL[i] }]}>{PLACE[i]}</Text>
                  </View>
                </View>
              );
            })}
          </View>
          {rows.map((r) => (
            <Text key={`${r.place}-${r.name}`} style={[type.small, { marginTop: 6 }]}>
              {r.place}.º {r.name}: {pl(r.points, 'punto', 'puntos')} · {pl(r.attendances, 'asistencia', 'asistencias')} · {pl(r.workoutDays, 'día entrenado', 'días entrenados')} · {pl(r.sets, 'serie', 'series')}
            </Text>
          ))}
        </>
      ) : (
        <Text style={[type.body, { marginTop: spacing.sm }]}>Todavía nadie suma puntos este mes. ¡Entrena y gana el primer lugar!</Text>
      )}
    </Card>
  );
}
