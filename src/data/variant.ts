/**
 * Qué app se compila. EXPO_PUBLIC_APP_VARIANT se fija al compilar (eas.json):
 * - "cliente": FARRACH PERFORMANCE para clientes (inscripción, entrenamiento, reservas). Sin panel.
 * - "entrenador": FARRACH COACH, solo el panel del administrador.
 * - sin valor: app completa (cliente y administrador en la misma app).
 */
import type { Role } from '../domain/models';

export type Variant = 'completa' | 'cliente' | 'entrenador';

const raw = process.env.EXPO_PUBLIC_APP_VARIANT;
export const VARIANT: Variant = raw === 'cliente' || raw === 'entrenador' ? raw : 'completa';

export const CLIENT_APP_NAME = 'FARRACH PERFORMANCE';
export const COACH_APP_NAME = 'FARRACH COACH';

/** Rol que puede usar esta app (null = cualquiera). */
export const ALLOWED_ROLE: Role | null = VARIANT === 'cliente' ? 'client' : VARIANT === 'entrenador' ? 'admin' : null;

export function roleAllowed(role: Role): boolean {
  return ALLOWED_ROLE == null || role === ALLOWED_ROLE;
}

export function wrongAppMessage(role: Role): string {
  return role === 'admin'
    ? `Esta app es para clientes. Ingresa al panel desde la app ${COACH_APP_NAME}.`
    : `Esta app es solo para el entrenador. Usa la app ${CLIENT_APP_NAME}.`;
}
