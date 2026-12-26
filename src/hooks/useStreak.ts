import { useMemo } from 'react';
import { useDb } from '../data/store';
import { dayKey } from '../domain/ranking';
import { streak, trainingDates, type Streak } from '../domain/streak';
import { useNow } from './useNow';

/** Racha de un cliente; se recalcula al entrenar y al cambiar de día. */
export function useStreak(clientId: string): Streak {
  const db = useDb();
  const today = dayKey(new Date(useNow()).toISOString());
  return useMemo(() => streak(
    trainingDates(db.workoutLogs.filter((l) => l.clientId === clientId), db.bookings.filter((b) => b.clientId === clientId), db.sessions),
    Date.parse(`${today}T23:59:59-06:00`),
  ), [db.workoutLogs, db.bookings, db.sessions, clientId, today]);
}
