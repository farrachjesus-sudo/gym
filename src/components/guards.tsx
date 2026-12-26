import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../domain/models';
import { membership } from '../domain/rules';
import { useNow } from '../hooks/useNow';
import { VARIANT } from '../data/variant';

/** Protege rutas por rol. Un cliente que intente abrir /admin vuelve a su área. */
export function RequireRole({ role, children, allowExpired }: { role: Role | 'any'; children: React.ReactNode; allowExpired?: boolean }) {
  const { user } = useAuth();
  const now = useNow();
  if (!user) return <Redirect href={VARIANT === 'entrenador' ? '/login' : '/welcome'} />;
  if (role !== 'any' && user.role !== role) return <Redirect href="/" />;
  if (user.incomplete) return <Redirect href="/completar-cuenta" />;
  if (user.role === 'client' && user.status === 'pending') return <Redirect href="/completar-pago" />;
  // Mensualidad vencida: solo puede ver su cuenta y pagar (o eliminar su cuenta). El servidor también bloquea los datos.
  if (user.role === 'client' && !allowExpired && membership(user.paidUntil, now).state === 'vencida') return <Redirect href="/mensualidad" />;
  if (user.role === 'client' && user.mustChangePassword) return <Redirect href="/cambiar-clave" />;
  return <>{children}</>;
}

export function withRole<P extends object>(role: Role | 'any', C: React.ComponentType<P>, allowExpired = false) {
  return function Guarded(props: P) {
    return <RequireRole role={role} allowExpired={allowExpired}><C {...props} /></RequireRole>;
  };
}
