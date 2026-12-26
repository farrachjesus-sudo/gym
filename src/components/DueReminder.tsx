import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { scheduleDueReminder } from '../services/dueReminder';
import { fmtDue } from '../utils/dates';

/** Mantiene al día la notificación del teléfono: se reprograma al renovar y se cancela al cerrar sesión. */
export function DueReminder() {
  const { user } = useAuth();
  const until = user?.role === 'client' && user.status === 'active' ? user.paidUntil : undefined;
  useEffect(() => {
    scheduleDueReminder(until, until ? `Tu mensualidad vence el ${fmtDue(until)}. Págala por SINPE y sube la foto para no perder tu acceso.` : '').catch(() => {});
  }, [until]);
  return null;
}
