import { useEffect } from 'react';
import { router } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { MODE } from '../data/api';
import { useNotices } from '../hooks/useNotices';
import { disableCoachNotices, enableCoachNotices, notifyNew, onNoticeTap } from '../services/coachNotices';

/** Notificaciones del teléfono para el entrenador. Se apagan al cerrar sesión. */
export function CoachNotices() {
  const { user } = useAuth();
  const { notices } = useNotices();
  const on = MODE === 'remote' && user?.role === 'admin';
  useEffect(() => { (on ? enableCoachNotices() : disableCoachNotices()).catch(() => {}); }, [on]);
  useEffect(() => { if (on) notifyNew(notices).catch(() => {}); }, [on, notices]);
  useEffect(() => (on ? onNoticeTap((href) => router.push(href as never)) : undefined), [on]);
  return null;
}
