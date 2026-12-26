import { useEffect, useMemo } from 'react';
import { router, usePathname } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import type { User } from '../domain/models';
import { openNotices, setPhysioPings, useClientNotices } from '../hooks/useClientNotices';
import { useStreak } from '../hooks/useStreak';
import { enableClientNotices, notifyNew, onNoticeTap, syncReminders, type Reminder } from '../services/coachNotices';
import { fmtTime } from '../utils/dates';

const SESSION_NOTICE_MS = 2 * 3600e3;

/** Notificaciones del teléfono para clientes y fisioterapeuta. En la web solo alimenta la campana. */
export function ClientNotices() {
  const { user } = useAuth();
  const on = api.MODE === 'remote' && (user?.role === 'client' || user?.role === 'physio');
  useEffect(() => { openNotices(on ? user!.id : ''); }, [on, user]);
  return on ? <Active me={user!} /> : null;
}

function Active({ me }: { me: User }) {
  const db = useDb();
  const path = usePathname();
  const { notices } = useClientNotices(me);
  const st = useStreak(me.id);
  useEffect(() => { enableClientNotices().catch(() => {}); return () => { syncReminders([]).catch(() => {}); }; }, []);
  useEffect(() => onNoticeTap((href) => router.push(href as never), true), []);
  useEffect(() => {
    let live = true;
    const load = () => { api.physioPings().then((p) => { if (live) setPhysioPings(me.id, p); }).catch(() => {}); };
    load();
    const id = setInterval(load, 60000);
    return () => { live = false; clearInterval(id); };
  }, [me.id]);
  // Si ya está leyendo esa conversación, no hace falta que suene.
  useEffect(() => { notifyNew(notices.map((n) => (n.href === path ? { ...n, seen: true } : n)), me.id).catch(() => {}); }, [notices, path, me.id]);

  const active = me.role === 'client' && me.status === 'active';
  const reminders = useMemo((): Reminder[] => {
    if (!active) return [];
    const mine = new Set(db.bookings.filter((b) => b.clientId === me.id && b.status === 'reservada').map((b) => b.sessionId));
    const list = db.sessions.filter((s) => mine.has(s.id) && !s.cancelled).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(-20).map((s): Reminder => ({
      id: `sesion-${s.id}`, at: new Date(new Date(s.startsAt).getTime() - SESSION_NOTICE_MS), title: '🥊 Hoy entrenas',
      body: `${s.title} a las ${fmtTime(s.startsAt)}${s.location ? ` · ${s.location}` : ''}. Llega 10 minutos antes.`, href: '/calendario',
    }));
    if (st.deadline) {
      list.push({ id: 'racha', at: new Date(`${st.deadline}T17:00:00-06:00`), title: '🔥 Hoy se rompe tu racha', href: '/progreso',
        body: `Llevas ${st.days} ${st.days === 1 ? 'día' : 'días'}. Entrena hoy, aunque sea poco, para no perderla.` });
    }
    return list;
  }, [active, db.bookings, db.sessions, me.id, st.deadline, st.days]);
  useEffect(() => { syncReminders(reminders).catch(() => {}); }, [reminders]);
  return null;
}
