/**
 * Ranking mensual de esfuerzo. Puntos de cada cliente en un mes (hora de Costa Rica):
 *  - 15 por cada sesión a la que ASISTIÓ (la marca el entrenador, por eso vale más).
 *  - 10 por cada día con al menos un entrenamiento completado (varios el mismo día cuentan una vez).
 *  -  1 por cada serie registrada (cargas y repeticiones), hasta 20 por día.
 *  -  5 por cada día con medidas registradas, hasta 2 veces al mes.
 * Desempate: más asistencias, luego más días entrenados, luego el nombre.
 * La función del servidor `monthly_ranking` (supabase/migrations/20261220000000_ranking.sql) usa la misma regla.
 */
import type { Booking, Measurement, TrainingSession, User, WorkoutLog } from './models';

export const POINTS = { attendance: 15, workoutDay: 10, set: 1, maxSetsPerDay: 20, measurementDay: 5, maxMeasurementDays: 2 } as const;

const CR_OFFSET_MS = 6 * 60 * 60 * 1000; // Costa Rica: UTC−6 todo el año.
/** "2026-12" del instante dado, en hora de Costa Rica. */
export const monthKey = (iso: string | Date) => new Date(new Date(iso).getTime() - CR_OFFSET_MS).toISOString().slice(0, 7);
/** "2026-12-26" del instante dado, en hora de Costa Rica. */
export const dayKey = (iso: string) => new Date(new Date(iso).getTime() - CR_OFFSET_MS).toISOString().slice(0, 10);
/** Mes anterior / siguiente de "AAAA-MM". */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthLabel = (month: string) => { const [y, m] = month.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };

export interface RankingRow {
  clientId: string;
  name: string;
  points: number;
  attendances: number;
  workoutDays: number;
  sets: number;
  measurementDays: number;
  /** 1 = primer lugar. Empates reales comparten lugar. */
  place: number;
}

export function monthlyRanking(input: {
  month: string; clients: User[]; sessions: TrainingSession[]; bookings: Booking[]; logs: WorkoutLog[]; measurements: Measurement[];
}): RankingRow[] {
  const { month } = input;
  const sessionMonth = new Map(input.sessions.map((s) => [s.id, monthKey(s.startsAt)]));
  const rows = input.clients.filter((c) => c.role === 'client').map((c): RankingRow => {
    const attendances = input.bookings.filter((b) => b.clientId === c.id && b.status === 'asistio' && sessionMonth.get(b.sessionId) === month).length;
    const days = new Map<string, number>();
    for (const l of input.logs) {
      if (l.clientId !== c.id || !l.completed || monthKey(l.date) !== month) continue;
      const d = dayKey(l.date);
      const n = l.entries.reduce((a, e) => a + e.sets.filter((s) => s.reps > 0).length, 0);
      days.set(d, (days.get(d) ?? 0) + n);
    }
    const sets = [...days.values()].reduce((a, n) => a + Math.min(n, POINTS.maxSetsPerDay), 0);
    const mDays = new Set(input.measurements.filter((m) => m.clientId === c.id && monthKey(m.date) === month).map((m) => dayKey(m.date))).size;
    const measurementDays = Math.min(mDays, POINTS.maxMeasurementDays);
    const points = attendances * POINTS.attendance + days.size * POINTS.workoutDay + sets * POINTS.set + measurementDays * POINTS.measurementDay;
    return { clientId: c.id, name: c.partnerUsername ? `${c.username} y ${c.partnerUsername}` : c.name, points, attendances, workoutDays: days.size, sets, measurementDays, place: 0 };
  });
  rows.sort((a, b) => b.points - a.points || b.attendances - a.attendances || b.workoutDays - a.workoutDays || a.name.localeCompare(b.name, 'es'));
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.place = prev && prev.points === r.points && prev.attendances === r.attendances && prev.workoutDays === r.workoutDays ? prev.place : i + 1;
  });
  return rows;
}

/** "Ana R." — nombre y primera inicial del apellido, para anunciar ganadores sin exponer el nombre completo. */
export function shortName(name: string): string {
  if (/^[a-z0-9._]+ y [a-z0-9._]+$/.test(name)) return name; // pareja: los dos usuarios
  const [first, second] = name.trim().split(/\s+/);
  return second ? `${first} ${second[0].toUpperCase()}.` : first ?? '';
}
