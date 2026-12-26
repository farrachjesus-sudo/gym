import type { Booking, TrainingSession, WorkoutLog } from './models';
import { dayKey } from './ranking';

/** Días de descanso seguidos que no rompen la racha: descansar también es entrenar bien. */
export const REST_DAYS = 2;
export const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];

export interface Streak {
  /** Días entrenados de la racha actual (0 si se rompió). */
  days: number;
  best: number;
  today: boolean;
  /** Último día (AAAA-MM-DD) para entrenar sin perder la racha; '' si no hay racha. */
  deadline: string;
  trained: Set<string>;
  /** Día en que se alcanzó cada meta de la racha actual. */
  milestones: { days: number; at: string }[];
}

const toDay = (k: string) => Date.parse(`${k}T00:00:00Z`) / 86400e3;
export const addDays = (k: string, n: number) => new Date((toDay(k) + n) * 86400e3).toISOString().slice(0, 10);

/** Fechas en que la persona entrenó: entrenamientos completados y sesiones a las que asistió. */
export function trainingDates(logs: Pick<WorkoutLog, 'date' | 'completed'>[], bookings: Pick<Booking, 'sessionId' | 'status'>[], sessions: Pick<TrainingSession, 'id' | 'startsAt'>[]): string[] {
  const start = new Map(sessions.map((s) => [s.id, s.startsAt]));
  return [...logs.filter((l) => l.completed).map((l) => l.date), ...bookings.filter((b) => b.status === 'asistio').map((b) => start.get(b.sessionId) ?? '').filter(Boolean)];
}

/** Racha en días de Costa Rica. Se mantiene mientras no pasen más de REST_DAYS días sin entrenar. */
export function streak(dates: string[], now: number): Streak {
  const today = dayKey(new Date(now).toISOString());
  const first = new Map<string, string>();
  for (const d of dates) { const k = dayKey(d); if (k <= today && (!first.has(k) || d < first.get(k)!)) first.set(k, d); }
  const keys = [...first.keys()].sort();
  let run = 0, best = 0, milestones: Streak['milestones'] = [];
  keys.forEach((k, i) => {
    if (i && toDay(k) - toDay(keys[i - 1]) <= REST_DAYS + 1) run += 1; else { run = 1; milestones = []; }
    if (MILESTONES.includes(run)) milestones.push({ days: run, at: first.get(k)! });
    best = Math.max(best, run);
  });
  const deadline = keys.length ? addDays(keys[keys.length - 1], REST_DAYS + 1) : '';
  const alive = deadline >= today && keys.length > 0;
  return { days: alive ? run : 0, best, today: first.has(today), deadline: alive ? deadline : '', trained: new Set(keys), milestones: alive ? milestones : [] };
}
