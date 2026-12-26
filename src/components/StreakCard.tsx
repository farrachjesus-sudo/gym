import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Card } from './ui';
import { useNow } from '../hooks/useNow';
import { useStreak } from '../hooks/useStreak';
import { dayKey } from '../domain/ranking';
import { addDays, MILESTONES, REST_DAYS } from '../domain/streak';
import { colors, spacing, type } from '../theme';

const LETTER = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];
const NAME = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const weekday = (k: string) => new Date(`${k}T12:00:00Z`).getUTCDay();
const plural = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;

/** Racha de entrenamiento con los últimos 7 días. */
export function StreakCard({ clientId }: { clientId: string }) {
  const s = useStreak(clientId);
  const today = dayKey(new Date(useNow()).toISOString());
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const next = MILESTONES.find((m) => m > s.days);
  const when = s.deadline === today ? 'hoy' : s.deadline === addDays(today, 1) ? 'mañana' : `el ${NAME[weekday(s.deadline || today)]}`;
  const text = !s.days ? (s.best ? 'Tu racha terminó. Entrena hoy y empieza otra.' : 'Entrena hoy y empieza tu racha.')
    : s.today ? `¡Hoy ya entrenaste!${next ? ` Te ${next - s.days === 1 ? 'falta' : 'faltan'} ${plural(next - s.days)} para llegar a ${next}.` : ''}`
      : `Entrena a más tardar ${when} para no perderla.`;
  return (
    <Card highlight={s.days > 0}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Ionicons name={s.days ? 'flame' : 'flame-outline'} size={44} color={s.days ? colors.gold : colors.goldLine} />
        <View style={{ flex: 1 }}>
          <Text style={type.overline}>MI RACHA</Text>
          <Text style={type.title}>{plural(s.days)}</Text>
        </View>
        {s.best ? <Text style={[type.small, { textAlign: 'right' }]}>{`Mejor racha\n${plural(s.best)}`}</Text> : null}
      </View>
      <Text style={[type.body, { marginTop: spacing.sm }]}>{text}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md }}>
        {week.map((k) => {
          const done = s.trained.has(k);
          return (
            <View key={k} accessible accessibilityLabel={`${NAME[weekday(k)]}: ${done ? 'entrenaste' : 'sin entrenar'}`} style={{ alignItems: 'center', gap: 4 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? colors.gold : 'transparent', borderWidth: 1, borderColor: done || k === today ? colors.gold : colors.border }}>
                {done ? <Ionicons name="checkmark" size={18} color={colors.black} /> : null}
              </View>
              <Text style={[type.small, k === today && { color: colors.gold, fontWeight: '800' }]}>{LETTER[weekday(k)]}</Text>
            </View>
          );
        })}
      </View>
      <Text style={[type.small, { marginTop: spacing.sm }]}>Cuentan los días que completas un entrenamiento o asistes a una sesión. Descansar hasta {REST_DAYS} días seguidos no la rompe.</Text>
    </Card>
  );
}

/** Racha en la ficha del cliente, para el entrenador. */
export function StreakBadge({ clientId }: { clientId: string }) {
  const { days } = useStreak(clientId);
  return days ? <Badge label={`🔥 Racha ${plural(days)}`} tone="gold" /> : null;
}
