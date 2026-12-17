import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../domain/models';

/** Protege rutas por rol. Un cliente que intente abrir /admin vuelve a su área. */
export function RequireRole({ role, children }: { role: Role | 'any'; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Redirect href="/welcome" />;
  if (role !== 'any' && user.role !== role) return <Redirect href="/" />;
  if (user.role === 'client' && user.mustChangePassword) return <Redirect href="/cambiar-clave" />;
  return <>{children}</>;
}

export function withRole<P extends object>(role: Role | 'any', C: React.ComponentType<P>) {
  return function Guarded(props: P) {
    return <RequireRole role={role}><C {...props} /></RequireRole>;
  };
}
