import { useMemo, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '../domain/models';
import { useDb } from '../data/store';
import { buildClientNotices, buildPhysioNotices, type ClientNotice, type PhysioPing } from '../domain/clientNotices';
import { EPOCH } from '../domain/notices';
import { useNow } from './useNow';
import { useStreak } from './useStreak';

/** Lo visto y los avisos de fisioterapia, siempre de la cuenta abierta: nunca se mezclan entre personas. */
let state: { userId: string; readAt: string; physio: PhysioPing[] } = { userId: '', readAt: EPOCH, physio: [] };
const subs = new Set<() => void>();
const set = (v: typeof state) => { state = v; subs.forEach((f) => f()); };
const key = (id: string) => `farrach.client.read.${id}`;

export function openNotices(userId: string) {
  if (state.userId === userId) return;
  set({ userId, readAt: EPOCH, physio: [] });
  if (userId) AsyncStorage.getItem(key(userId)).then((v) => { if (v && state.userId === userId && v > state.readAt) set({ ...state, readAt: v }); }).catch(() => {});
}
export function setPhysioPings(userId: string, physio: PhysioPing[]) {
  if (state.userId === userId && JSON.stringify(physio) !== JSON.stringify(state.physio)) set({ ...state, physio });
}
export function markClientNoticesRead(userId: string, at: string | undefined) {
  if (!at || state.userId !== userId || at <= state.readAt) return;
  set({ ...state, readAt: at });
  AsyncStorage.setItem(key(userId), at).catch(() => {});
}

const WEEK = 7 * 86400e3;
export function useClientNotices(me: User): { notices: ClientNotice[]; read: string; unread: number } {
  const db = useDb();
  const now = useNow(60000);
  const { milestones } = useStreak(me.id);
  const st = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
  const mine = st.userId === me.id ? st : null;
  const physio = mine?.physio;
  const notices = useMemo(() => {
    if (me.role === 'physio') return buildPhysioNotices(physio ?? []);
    return buildClientNotices({ userId: me.id, messages: db.messages, routines: db.routines.filter((r) => r.clientIds.includes(me.id)), payments: db.payments, posts: db.posts, physio: physio ?? [], milestones });
  }, [me.id, me.role, db.messages, db.routines, db.payments, db.posts, physio, milestones]);
  const read = mine?.readAt ?? EPOCH;
  const since = new Date(now - WEEK).toISOString();
  return { notices, read, unread: notices.filter((n) => !n.seen && n.at > read && n.at > since).length };
}
