import { useMemo, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDb } from '../data/store';
import { buildNotices, EPOCH } from '../domain/notices';

const KEY = 'farrach.notices.read';
let readAt: string = EPOCH;
const subs = new Set<() => void>();
const set = (v: string) => { readAt = v; subs.forEach((f) => f()); };
AsyncStorage.getItem(KEY).then((v) => { if (v && v > readAt) set(v); }).catch(() => {});

/** Marca como vistos los avisos hasta la fecha indicada. */
export function markNoticesRead(at: string | undefined) {
  if (!at || at <= readAt) return;
  set(at);
  AsyncStorage.setItem(KEY, at).catch(() => {});
}

/** Avisos del entrenador (suscripciones y pagos) y cuántos no ha visto. */
export function useNotices() {
  const db = useDb();
  const read = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => readAt, () => readAt);
  const notices = useMemo(() => buildNotices({ enrollments: db.enrollments, claims: db.paymentClaims ?? [], payments: db.payments, users: db.users }),
    [db.enrollments, db.paymentClaims, db.payments, db.users]);
  return { notices, read, unread: notices.filter((n) => n.at > read).length };
}
