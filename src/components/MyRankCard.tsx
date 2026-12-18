import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from './ui';
import { useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { monthKey, monthLabel, POINTS } from '../domain/ranking';
import { colors, spacing, type } from '../theme';

const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const MEDAL = ['#C9A66B', '#C0C0C0', '#B87333'];

/** Lugar del cliente en el ranking de este mes. Solo muestra SUS datos. */
export function MyRankCard() {
  const me = useMe();
  const db = useDb();
  const month = monthKey(new Date());
  const [r, setR] = useState<api.MyRank | null | undefined>(undefined);
  // Se recalcula cuando cambian sus entrenamientos, medidas o asistencias.
  const deps = `${db.workoutLogs.length}|${db.measurements.length}|${db.bookings.map((b) => b.status).join('')}`;
  useEffect(() => {
    let alive = true;
    api.myMonthlyRank(me, month).then((x) => { if (alive) setR(x); }).catch(() => { if (alive) setR(null); });
    return () => { alive = false; };
  }, [me, month, deps]);
  if (r === undefined) return null;
  const podium = r && r.points > 0 && r.place <= 3;
  return (
    <Card highlight>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Ionicons name="trophy" size={34} color={podium ? MEDAL[r!.place - 1] : colors.textMuted} />
        <View style={{ flex: 1 }}>
          <Text style={type.overline}>RANKING DE {monthLabel(month).toUpperCase()}</Text>
          {r && r.points > 0 ? (
            <>
              <Text style={type.subtitle}>Vas en el {r.place}.º lugar de {r.participants}</Text>
              <Text style={[type.small, { color: colors.gold, fontWeight: '800' }]}>{pl(r.points, 'punto', 'puntos')} · {pl(r.attendances, 'asistencia', 'asistencias')} · {pl(r.workoutDays, 'día entrenado', 'días entrenados')}</Text>
            </>
          ) : (
            <Text style={type.subtitle}>Suma tus primeros puntos del mes</Text>
          )}
        </View>
      </View>
      <Text style={[type.small, { marginTop: spacing.sm }]}>
        Asistencia {POINTS.attendance} pts · día entrenado {POINTS.workoutDay} pts · cada serie registrada {POINTS.set} pt · medidas {POINTS.measurementDay} pts.
        Los tres primeros del mes ganan el podio.
      </Text>
    </Card>
  );
}
