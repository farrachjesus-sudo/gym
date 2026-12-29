/**
 * Reglas de negocio puras (sin dependencias de React Native), probadas en tests/.
 */
import { AMBIENCES, type Booking, type Enrollment, type EnrollmentStatus, type MusicSettings, type Payment, type TrainingSession, type User } from './models';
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

/** Personas con reserva activa: una pareja cuenta como 2. */
export const bookedSeats = (sessionId: string, bookings: Booking[]): number => activeBookings(sessionId, bookings).reduce((n, b) => n + (b.seats ?? 1), 0);
/** Plazas que necesita un cliente en una sesión. */
export const seatsFor = (session: TrainingSession, client: User): number => (session.modality === 'grupo' && client.partnerUsername ? 2 : 1);

export function seatsLeft(session: TrainingSession, bookings: Booking[]): number {
  const cap = clampCapacity(session.modality, session.capacity);
  return Math.max(0, cap - bookedSeats(session.id, bookings));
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
  const need = seatsFor(session, client);
  if (seatsLeft(session, bookings) < need) return { ok: false, reason: need === 2 ? 'No quedan 2 plazas para ustedes.' : 'No quedan plazas disponibles.' };
  return { ok: true };
}

/** El admin no puede reducir la capacidad por debajo de las reservas existentes. */
export function canSetCapacity(session: TrainingSession, newCapacity: number, bookings: Booking[]): BookingCheck {
  const booked = bookedSeats(session.id, bookings);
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
  if (enrollment.free) return true; // cortesía del administrador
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
 * Referencia corta de una inscripción, para la descripción o nota del pago con tarjeta.
 * El cliente la escribe al pagar y el administrador la ve en la solicitud, así sabe de quién es cada pago.
 */
export function enrollmentReference(enrollmentId: string): string {
  return 'FP-' + enrollmentId.replace(/[^0-9a-zA-Z]/g, '').slice(0, 6).toUpperCase();
}

/**
 * Valida el enlace de pago con tarjeta: solo https (página segura del proveedor), sin espacios, máx. 500.
 * Vacío = sin configurar. Lanza un mensaje claro si no es válido. La misma regla existe en la base de datos.
 */
export function normalizePaymentInfo(p: { cardPaymentUrl: string }): { cardPaymentUrl: string } {
  const url = p.cardPaymentUrl.trim();
  if (!url) return { cardPaymentUrl: '' };
  if (url.length > 500) throw new Error('El enlace de pago es demasiado largo.');
  if (!/^https:\/\/[^\s/?#]+\.[^\s]+$/.test(url)) throw new Error('El enlace de pago debe empezar con https:// y no puede tener espacios.');
  return { cardPaymentUrl: url };
}

/**
 * Valida la música elegida por el administrador. Fuentes válidas: vacío (pista original), `https://…`,
 * `storage:music/…` (archivo subido al servidor) y, solo en modo local, `file://…`.
 * Lanza un mensaje claro si algo no es válido. La base de datos aplica la misma regla.
 */
export function normalizeMusicSettings(m: MusicSettings, opts: { allowFile: boolean }): MusicSettings {
  const tracks = {} as MusicSettings['tracks'];
  for (const a of AMBIENCES) {
    const t = m.tracks?.[a] ?? { title: '', source: '' };
    const source = (t.source ?? '').trim();
    const title = (t.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (source) {
      if (source.length > 500) throw new Error('El enlace de la música es demasiado largo.');
      const ok = /^https:\/\/[^\s/?#]+\.[^\s]+$/.test(source) || /^storage:music\/[A-Za-z0-9._\-/]+$/.test(source)
        || (opts.allowFile && /^file:\/\/\S+$/.test(source));
      if (!ok) throw new Error('El enlace de la música debe empezar con https:// y no puede tener espacios.');
    }
    tracks[a] = { title: source ? title : '', source };
  }
  return { enabled: m.enabled !== false, tracks };
}

// ======================= NOMBRE DE USUARIO =======================
/** Solo la web exige un número en los usuarios nuevos (decisión del entrenador); Android no. Quien ya tiene usuario lo conserva. */
export const usernameHelp = (needsNumber: boolean) => (needsNumber
  ? 'El usuario lleva letras sin tilde y al menos un número, de 3 a 20 en total. Ejemplo: ana123'
  : 'El usuario lleva de 3 a 20 letras sin tilde, números, punto o guion bajo. Ejemplo: ana.rojas');
export const cleanUsername = (s: string) => s.trim().toLowerCase().replace(/^@/, '');
export const isUsername = (s: string, needsNumber: boolean) => /^[a-z0-9._]{3,20}$/.test(s) && /[a-z]/.test(s) && (!needsNumber || /[0-9]/.test(s));

// ======================= MENSUALIDAD =======================
export const REMINDER_DAYS = 2;
export type MembershipState = 'sin_vencimiento' | 'al_dia' | 'por_vencer' | 'vencida';
/** Día calendario en Costa Rica (UTC-6, sin horario de verano). */
const crDay = (ms: number) => Math.floor((ms - 6 * 3600e3) / 86400e3);

/** Estado de la mensualidad para mostrarla. El cierre real del acceso lo hace el servidor. */
export function membership(paidUntil: string | undefined, now: number): { state: MembershipState; days: number } {
  if (!paidUntil) return { state: 'sin_vencimiento', days: 0 };
  const end = new Date(paidUntil).getTime();
  const days = crDay(end) - crDay(now);
  if (end <= now) return { state: 'vencida', days: Math.min(days, 0) };
  return { state: days <= REMINDER_DAYS ? 'por_vencer' : 'al_dia', days };
}

/** Referencia que el cliente escribe en la descripción del SINPE de su mensualidad. */
export const monthlyReference = (userId: string) => 'MES-' + userId.replace(/[^0-9a-zA-Z]/g, '').slice(0, 6).toUpperCase();

/**
 * En la web la cuenta se crea solo con usuario y contraseña. El servidor necesita un correo y un nombre de dos palabras: se
 * forman con el usuario. Es una dirección interna: nadie recibe mensajes ahí y no se muestra en la app.
 */
const NO_EMAIL = '@farrachperformance.expo.app';
export const internalEmail = (username: string) => username + NO_EMAIL;
export const internalName = (username: string) => `${username} Cliente`;
/** Correo para mostrar: vacío si la cuenta se creó solo con usuario. */
export const shownEmail = (email: string) => (email.endsWith(NO_EMAIL) ? '' : email);
/** "ana123 Cliente" (o "ana123 C." en el podio) → "ana123". Los nombres reales no cambian. */
export const shownName = (name: string) => name.replace(/^([a-z0-9._]*\d[a-z0-9._]*) (Cliente|C\.)$/, '$1');
