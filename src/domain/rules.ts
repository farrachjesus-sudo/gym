/**
 * Reglas de negocio puras (sin dependencias de React Native), probadas en tests/.
 */
import type { Booking, Enrollment, EnrollmentStatus, Payment, TrainingSession, User } from './models';
import { ENROLLMENT_FEE_CRC } from './money';

export const GROUP_MAX_CAPACITY = 6;
export const PERSONAL_CAPACITY = 1;

export function maxCapacityFor(modality: TrainingSession['modality']): number {
  return modality === 'grupo' ? GROUP_MAX_CAPACITY : PERSONAL_CAPACITY;
}

/** Normaliza la capacidad pedida por el entrenador al límite de la modalidad. */
export function clampCapacity(modality: TrainingSession['modality'], requested: number): number {
  return Math.max(1, Math.min(maxCapacityFor(modality), Math.round(requested || 1)));
}

export function activeBookings(sessionId: string, bookings: Booking[]): Booking[] {
  return bookings.filter((b) => b.sessionId === sessionId && b.status !== 'cancelada');
}

export function seatsLeft(session: TrainingSession, bookings: Booking[]): number {
  const cap = clampCapacity(session.modality, session.capacity);
  return Math.max(0, cap - activeBookings(session.id, bookings).length);
}

export type BookingCheck = { ok: true } | { ok: false; reason: string };

export function canBook(session: TrainingSession, client: User | undefined, bookings: Booking[], nowMs: number): BookingCheck {
  if (!client || client.role !== 'client') return { ok: false, reason: 'Solo los clientes pueden reservar.' };
  if (client.status !== 'active') return { ok: false, reason: 'Tu cuenta no está activa. Contacta a tu entrenador.' };
  if (session.cancelled) return { ok: false, reason: 'La sesión fue cancelada.' };
  if (new Date(session.startsAt).getTime() <= nowMs) return { ok: false, reason: 'La sesión ya comenzó o terminó.' };
  if (session.modality === 'personal' && session.clientId && session.clientId !== client.id) {
    return { ok: false, reason: 'Sesión personal asignada a otro cliente.' };
  }
  if (activeBookings(session.id, bookings).some((b) => b.clientId === client.id)) {
    return { ok: false, reason: 'Ya tienes una reserva en esta sesión.' };
  }
  if (seatsLeft(session, bookings) <= 0) return { ok: false, reason: 'No quedan plazas disponibles.' };
  return { ok: true };
}

/** El admin no puede reducir la capacidad por debajo de las reservas existentes. */
export function canSetCapacity(session: TrainingSession, newCapacity: number, bookings: Booking[]): BookingCheck {
  const booked = activeBookings(session.id, bookings).length;
  if (newCapacity > maxCapacityFor(session.modality)) {
    return { ok: false, reason: `Máximo ${maxCapacityFor(session.modality)} plaza(s) para esta modalidad.` };
  }
  if (newCapacity < booked) return { ok: false, reason: `Ya hay ${booked} reservas; no se puede bajar a ${newCapacity}.` };
  return { ok: true };
}

// ---------- Inscripciones y pagos ----------

/** Total CONFIRMADO de pagos de inscripción asociados. Pagos solo registrados o anulados no cuentan. */
export function confirmedEnrollmentPaid(enrollment: Enrollment, payments: Payment[]): number {
  return payments
    .filter((p) => p.enrollmentId === enrollment.id && p.concept === 'inscripcion' && p.status === 'confirmado')
    .reduce((s, p) => s + p.amountCRC, 0);
}

export function isEnrollmentFeeCovered(enrollment: Enrollment, payments: Payment[]): boolean {
  return confirmedEnrollmentPaid(enrollment, payments) >= (enrollment.feeCRC || ENROLLMENT_FEE_CRC);
}

const TRANSITIONS: Record<EnrollmentStatus, EnrollmentStatus[]> = {
  solicitada: ['pendiente_pago', 'rechazada'],
  pendiente_pago: ['pagada', 'rechazada'],
  pagada: ['confirmada', 'rechazada'],
  confirmada: [],
  rechazada: ['solicitada'],
};

/**
 * Valida una transición de estado. La regla clave: "pagada" exige pagos CONFIRMADOS por el
 * administrador que cubran la tarifa. Pulsar un botón en el lado del cliente nunca basta.
 */
export function checkEnrollmentTransition(
  enrollment: Enrollment,
  to: EnrollmentStatus,
  payments: Payment[],
  actor: User | undefined,
): BookingCheck {
  if (!actor || actor.role !== 'admin') return { ok: false, reason: 'Solo el administrador puede cambiar inscripciones.' };
  if (!TRANSITIONS[enrollment.status].includes(to)) {
    return { ok: false, reason: `No se puede pasar de "${enrollment.status}" a "${to}".` };
  }
  if ((to === 'pagada' || to === 'confirmada') && !isEnrollmentFeeCovered(enrollment, payments)) {
    return { ok: false, reason: 'No hay pagos confirmados que cubran la inscripción.' };
  }
  return { ok: true };
}

export const ENROLLMENT_STATUS_LABEL: Record<EnrollmentStatus, string> = {
  solicitada: 'Solicitada',
  pendiente_pago: 'Pendiente de pago',
  pagada: 'Pagada',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
};

// ---------- Validaciones de formulario ----------
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
/** Teléfono CR: 8 dígitos, opcional +506. */
export const isPhoneCR = (v: string) => /^(\+?506)?\s?\d{4}[-\s]?\d{4}$/.test(v.trim());

export function passwordProblems(pw: string): string | null {
  if (pw.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Usa letras y números.';
  return null;
}

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

/**
 * Referencia corta de una inscripción, para la descripción del pago SINPE Móvil.
 * El cliente la escribe al pagar y el administrador la ve en la solicitud, así sabe de quién es cada pago.
 */
export function enrollmentReference(enrollmentId: string): string {
  return 'FP-' + enrollmentId.replace(/[^0-9a-zA-Z]/g, '').slice(0, 6).toUpperCase();
}

/** "88887777" → "8888-7777". */
export function formatPhoneCR(digits: string): string {
  const d = digits.replace(/\D/g, '').replace(/^506/, '');
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4)}` : digits;
}

/** Valida y normaliza los datos SINPE (teléfono a 8 dígitos). Lanza un mensaje claro si no son válidos. */
export function normalizePaymentInfo(p: { sinpePhone: string; sinpeName: string }): { sinpePhone: string; sinpeName: string } {
  const phone = p.sinpePhone.replace(/\D/g, '').replace(/^506(?=\d{8}$)/, '');
  const name = p.sinpeName.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (phone && phone.length !== 8) throw new Error('El número SINPE Móvil debe tener 8 dígitos.');
  if (phone && !name) throw new Error('Indica el nombre del titular, tal como aparece en SINPE Móvil.');
  return { sinpePhone: phone, sinpeName: phone ? name : '' };
}
