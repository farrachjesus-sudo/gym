/** Modelos de dominio de FARRACH PERFORMANCE. Todos los importes en colones costarricenses (CRC), enteros. */

export type Role = 'admin' | 'client' | 'physio';
export type AccountStatus = 'pending' | 'active' | 'suspended';
export type Modality = 'personal' | 'grupo';
export type Area = 'boxeo' | 'fuerza' | 'preparacion' | 'funcional';
export type Ambience = 'preparacion' | 'entrenamiento' | 'finalizacion';

export interface ClientProfile {
  goal: string;
  experience: string;
  modality: Modality;
  /** Información relevante (salud, lesiones, preferencias) — solo con consentimiento. */
  relevantInfo: string;
  consentGiven: boolean;
  consentAt?: string;
}

export interface User {
  id: string;
  role: Role;
  email: string;
  name: string;
  phone: string;
  passwordHash: string;
  salt: string;
  status: AccountStatus;
  mustChangePassword: boolean;
  failedLogins: number;
  lockedUntil?: string;
  createdAt: string;
  profile?: ClientProfile;
  /** Hasta cuándo tiene acceso (mensualidad). Lo decide el servidor; vacío = sin vencimiento. */
  paidUntil?: string;
  /** Nombre de usuario único (modo en línea). */
  username?: string;
  /** Segunda persona de la cuenta (máximo 2): entrenan juntas y cada una tiene su usuario. */
  partnerUsername?: string;
  /** Falta elegir usuario o aceptar la política (cuentas de Google/Apple y clientes anteriores). */
  incomplete?: boolean;
}

/**
 * Ciclo de una inscripción:
 * solicitada → pendiente_pago → pagada (solo con pago CONFIRMADO por el admin) → confirmada (cuenta activa)
 * Cualquier estado → rechazada (solo admin).
 */
export type EnrollmentStatus = 'solicitada' | 'pendiente_pago' | 'pagada' | 'confirmada' | 'rechazada';

export interface Enrollment {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  goal: string;
  experience: string;
  modality: Modality;
  relevantInfo: string;
  consentGiven: boolean;
  feeCRC: number;
  status: EnrollmentStatus;
  createdAt: string;
  updatedAt: string;
  userId?: string;
  confirmationCode?: string;
  confirmedAt?: string;
  /** Cortesía del administrador: inscripción sin cobro. */
  free?: boolean;
  freeReason?: string;
}

export type PaymentConcept = 'inscripcion' | 'mensualidad' | 'sesion' | 'paquete' | 'plan' | 'otro';
export type PaymentMethod = 'efectivo' | 'sinpe_movil' | 'transferencia' | 'tarjeta' | 'paypal' | 'otro';
export type PaymentStatus = 'registrado' | 'confirmado' | 'anulado';

export interface Payment {
  id: string;
  enrollmentId?: string;
  clientId?: string;
  payerName: string;
  concept: PaymentConcept;
  amountCRC: number;
  method: PaymentMethod;
  reference: string;
  paidAt: string; // fecha del pago (ISO)
  status: PaymentStatus;
  /** Proveedor que originó el pago: 'manual' hoy; futuras pasarelas mañana. */
  provider: string;
  recordedBy: string;
  confirmedBy?: string;
  confirmedAt?: string;
  createdAt: string;
  notes: string;
  /** Pago con tarjeta verificado con la pasarela (Tilopay). */
  providerTx?: string;
  authCode?: string;
  cardBrand?: string;
  cardLast4?: string;
}

/** Aviso del cliente (desde el asistente) de que ya pagó. No paga nada: el entrenador lo revisa y confirma. */
export interface PaymentClaim {
  id: string; kind: ClaimKind; enrollmentId?: string; userId: string; receipt: string;
  /** Ruta de la foto del SINPE en la carpeta privada del servidor ('' si no subió foto). */
  photo: string; status: 'pendiente' | 'atendido' | 'rechazado'; createdAt: string;
}
export type ClaimKind = 'inscripcion' | 'mensualidad';

/** Intento de pago con tarjeta por Tilopay (lo ve solo el administrador). */
export interface CardOrder {
  id: string;
  /** tilopay = tarjeta · paypal = PayPal */
  provider: 'tilopay' | 'paypal';
  expectedAmount?: number;
  expectedCurrency?: string;
  enrollmentId: string;
  orderNumber: string;
  amountCRC: number;
  status: 'pendiente' | 'aprobada' | 'rechazada';
  txId?: string;
  authCode: string;
  cardBrand: string;
  cardLast4: string;
  message: string;
  createdAt: string;
  updatedAt: string;
}

/** Precios de sesiones, paquetes o planes. Los define el administrador; la app no inventa ninguno. */
export interface PriceItem {
  id: string;
  name: string;
  description: string;
  amountCRC: number;
  active: boolean;
}

export interface Exercise {
  id: string;
  name: string;
  area: Area;
  category: string;
  level: 'inicial' | 'intermedio' | 'avanzado';
  equipment: string;
  muscles: string;
  instructions: string[];
  safety: string[];
}

/** Video oficial de técnica: producción propia, con versión y aprobación humana. */
export interface ExerciseVideo {
  id: string;
  code: string; // FP-BX-JAB-V1
  exerciseId: string;
  version: number;
  path: string;
  width: number;
  height: number;
  durationSec: number;
  sizeBytes: number;
  status: 'revision' | 'aprobado' | 'publicado' | 'retirado';
  checklist: Record<string, boolean>;
  validatedBy: string;
  notes: string;
  createdAt: string;
  approvedAt?: string;
}

export interface RoutineItem {
  exerciseId: string;
  sets: number;
  reps: string; // "8-10", "3 min", "AMRAP"
  loadKg?: number;
  restSec: number;
  notes?: string;
}

export interface Routine {
  id: string;
  name: string;
  area: Area;
  description: string;
  clientIds: string[];
  items: RoutineItem[];
  timerPresetId?: string;
  updatedAt: string;
}

export interface TimerPreset {
  id: string;
  name: string;
  prepSec: number;
  workSec: number;
  restSec: number;
  cycles: number;
  exercises: string[];
  sounds: boolean;
  music: boolean;
}

export interface TrainingSession {
  id: string;
  title: string;
  modality: Modality;
  area: Area;
  startsAt: string;
  durationMin: number;
  capacity: number;
  location: string;
  notes: string;
  /** En sesiones 1:1 se puede reservar directamente para un cliente. */
  clientId?: string;
  cancelled: boolean;
}

export type BookingStatus = 'reservada' | 'cancelada' | 'asistio' | 'no_asistio';

export interface Booking {
  id: string;
  sessionId: string;
  clientId: string;
  status: BookingStatus;
  createdAt: string;
  /** Plazas que ocupa: 2 si reserva una pareja en un grupo. Sin valor = 1. */
  seats?: number;
}

export interface SetLog { reps: number; loadKg: number }
export interface WorkoutLog {
  id: string;
  clientId: string;
  routineId?: string;
  title: string;
  date: string;
  entries: { exerciseId: string; sets: SetLog[] }[];
  completed: boolean;
  durationSec?: number;
  rpe?: number;
  notes: string;
}

export interface Measurement {
  id: string;
  clientId: string;
  date: string;
  weightKg?: number;
  bodyFatPct?: number;
  waistCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  notes: string;
}

export interface Message {
  id: string;
  fromId: string;
  /** id de quien lo recibe. */
  toId: string;
  body: string;
  createdAt: string;
  readBy: string[];
}

export interface ContentPost {
  id: string;
  title: string;
  body: string;
  area: Area | 'general';
  published: boolean;
  createdAt: string;
}

export interface Preferences {
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  ambience: Ambience;
  autoMusicOnStart: boolean;
  fxEnabled: boolean;
  fxVolume: number; // 0..1
  haptics: boolean;
  keepAwake: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  musicEnabled: true,
  musicVolume: 0.6,
  ambience: 'entrenamiento',
  autoMusicOnStart: true,
  fxEnabled: true,
  fxVolume: 1,
  haptics: true,
  keepAwake: true,
};

/**
 * Música que el administrador elige para cada ambiente. `source` vacío = la pista original de la app.
 * Formas de `source`: `https://…` (enlace), `storage:<ruta>` (archivo subido al servidor) o
 * `file://…` (archivo copiado al teléfono, solo en modo local).
 */
export interface MusicTrackSetting { title: string; source: string }
export interface MusicSettings {
  /** Si es false, la música no suena en la app de los clientes (los avisos del cronómetro sí). */
  enabled: boolean;
  tracks: Record<Ambience, MusicTrackSetting>;
}
export const AMBIENCES: Ambience[] = ['preparacion', 'entrenamiento', 'finalizacion'];
export const DEFAULT_MUSIC: MusicSettings = {
  enabled: true,
  tracks: { preparacion: { title: '', source: '' }, entrenamiento: { title: '', source: '' }, finalizacion: { title: '', source: '' } },
};

/** Datos para que el cliente pague con tarjeta. Los define el administrador. */
export interface PaymentInfo {
  /**
   * Enlace de pago (https) que genera el proveedor de pagos del entrenador. El cliente paga en la página
   * segura del proveedor: la app nunca ve ni guarda datos de tarjetas. Vacío = aún no configurado.
   */
  cardPaymentUrl: string;
}

export interface Database {
  schemaVersion: number;
  users: User[];
  enrollments: Enrollment[];
  payments: Payment[];
  prices: PriceItem[];
  exercises: Exercise[];
  routines: Routine[];
  timerPresets: TimerPreset[];
  sessions: TrainingSession[];
  bookings: Booking[];
  workoutLogs: WorkoutLog[];
  measurements: Measurement[];
  messages: Message[];
  posts: ContentPost[];
  preferences: Record<string, Preferences>;
  paymentInfo?: PaymentInfo;
  music?: MusicSettings;
  cardOrders?: CardOrder[];
  paymentClaims?: PaymentClaim[];
  exerciseVideos?: ExerciseVideo[];
  /** Precio de la mensualidad que fija el entrenador (null = todavía sin definir). */
  monthlyFeeCRC?: number | null;
  /** Usuario de Instagram del negocio, sin @. */
  instagram?: string;
  /** Versión del catálogo de ejercicios ya incorporada (ver seed.ts). */
  catalogVersion?: number;
}

export const AREA_LABEL: Record<Area, string> = {
  boxeo: 'Boxeo técnico',
  fuerza: 'Fuerza e hipertrofia',
  preparacion: 'Preparación física',
  funcional: 'Entrenamiento funcional',
};

export const MODALITY_LABEL: Record<Modality, string> = {
  personal: 'Personal 1:1',
  grupo: 'Grupo reducido',
};
