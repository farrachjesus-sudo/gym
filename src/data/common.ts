/**
 * Piezas compartidas por los dos modos de datos (local en el teléfono y en línea con Supabase).
 */
import * as Crypto from 'expo-crypto';
import type { Database, Enrollment, Message, Modality, Payment, PaymentConcept, PaymentMethod, Preferences, User } from '../domain/models';
import { DEFAULT_PREFERENCES } from '../domain/models';
import { formatCRC } from '../domain/money';
import * as Rules from '../domain/rules';
import { getDb } from './store';

export class AppError extends Error {}
export const fail = (msg: string): never => { throw new AppError(msg); };
export const now = () => new Date().toISOString();
export const newId = () => Crypto.randomUUID();
export const norm = (email: string) => email.trim().toLowerCase();
export const sanitize = (s: string, max = 2000) => (s ?? '').toString().replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim().slice(0, max);

export interface EnrollmentForm {
  fullName: string; email: string; phone: string; goal: string; experience: string;
  modality: Modality; relevantInfo: string; consentGiven: boolean;
}

export interface PaymentInput {
  enrollmentId?: string; clientId?: string; payerName: string; concept: PaymentConcept;
  amountCRC: number; method: PaymentMethod; reference: string; paidAt: string; notes: string;
}

export interface SetupInput { name: string; email: string; phone: string; password: string; setupCode?: string }

/**
 * Credencial que el administrador entrega al cliente.
 *  - temp_password: contraseña temporal (modo local).
 *  - activation_code: código para "Activar mi cuenta" (modo en línea).
 *  - reset_code: código para "Restablecer contraseña" (modo en línea).
 */
/** Archivo de audio elegido en el teléfono (expo-document-picker). */
export interface AudioPick { uri: string; name: string; mimeType?: string; size?: number; file?: Blob }
export const MAX_MUSIC_BYTES = 25 * 1024 * 1024;
export const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|wav)$/i;
export function checkAudioPick(p: AudioPick): string {
  const ext = (p.name.match(AUDIO_EXT)?.[1] ?? '').toLowerCase();
  if (!ext) fail('Elige un archivo de audio .mp3, .m4a, .aac, .ogg o .wav.');
  if (p.size != null && p.size > MAX_MUSIC_BYTES) fail('El archivo supera los 25 MB. Usa un .mp3 o .m4a más liviano.');
  return ext;
}

/** Video de técnica elegido por el entrenador. */
export interface VideoPick { uri: string; width: number; height: number; durationSec: number; mimeType?: string | null; size?: number | null; file?: Blob }

/** Foto del SINPE elegida por el cliente. */
export interface PhotoPick { uri: string; mimeType?: string | null; size?: number | null; file?: Blob }
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' };
export function checkPhotoPick(p: PhotoPick): { ext: string; type: string } {
  const type = (p.mimeType || 'image/jpeg').toLowerCase();
  const ext = PHOTO_EXT[type];
  if (!ext) return fail('Elige una foto (JPG, PNG o WEBP).');
  if (p.size != null && p.size > MAX_PHOTO_BYTES) return fail('La foto supera los 10 MB. Toma una captura de pantalla del comprobante.');
  return { ext, type: ext === 'jpg' ? 'image/jpeg' : type };
}

/** Lugar del cliente en el ranking del mes (solo sus propios datos). */
export interface MyRank { place: number; points: number; participants: number; attendances: number; workoutDays: number; sets: number; measurementDays: number }

/** Registro propio de un cliente: queda pendiente hasta pagar la inscripción. */
export interface RegisterInput {
  username: string; fullName: string; email: string; password: string; consent: boolean;
  /** Solo la web: 1 o 2 personas. La primera usa `username`. */
  extras?: { people: { username: string; condition: string; injuries: string }[] };
}

export type SocialProvider = 'google' | 'apple';
export interface PhysioMessage { id: string; sender: 'client' | 'physio'; body: string; createdAt: string; read: boolean }
export interface PhysioThread { clientId: string; name: string; lastBody: string; lastAt: string; unread: number }

export interface PodiumRow { place: number; name: string; points: number; attendances: number; workoutDays: number; sets: number }

export type SecretKind = 'temp_password' | 'activation_code' | 'reset_code';
export interface IssuedSecret { secret: string; secretKind: SecretKind }

export function enrollmentConfirmationText(e: Enrollment, payments: Payment[]): string {
  const paid = Rules.confirmedEnrollmentPaid(e, payments);
  const last = payments.filter((p) => p.enrollmentId === e.id && p.status === 'confirmado').sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
  return [
    'FARRACH PERFORMANCE', 'CONFIRMACIÓN DE INSCRIPCIÓN', '',
    `Cliente: ${e.fullName}`, `Código: ${e.confirmationCode ?? '—'}`,
    `Modalidad: ${e.modality === 'personal' ? 'Entrenamiento personal 1:1' : 'Grupo reducido (máx. 6)'}`,
    e.free ? 'Inscripción: gratuita (cortesía)' : `Inscripción: ${formatCRC(e.feeCRC)} — pagado ${formatCRC(paid)}`,
    last ? `Fecha de pago: ${new Date(last.paidAt).toLocaleDateString('es-CR')}` : '',
    `Confirmada: ${e.confirmedAt ? new Date(e.confirmedAt).toLocaleDateString('es-CR') : '—'}`, '',
    'STRENGTH · CONTROL · PERFORMANCE',
  ].filter((l) => l !== undefined).join('\n');
}

export function getPreferences(userId: string | undefined): Preferences {
  return { ...DEFAULT_PREFERENCES, ...(userId ? getDb().preferences[userId] : undefined) };
}

/** Un cliente solo ve lo suyo. El admin lo ve todo. */
export function canSeeMessage(u: User, m: Message) {
  if (u.role === 'admin') return true;
  return m.fromId === u.id || m.toId === u.id;
}

export const scoped = {
  routines: (db: Database, u: User) => (u.role === 'admin' ? db.routines : db.routines.filter((r) => r.clientIds.includes(u.id))),
  bookings: (db: Database, u: User) => (u.role === 'admin' ? db.bookings : db.bookings.filter((b) => b.clientId === u.id)),
  logs: (db: Database, u: User) => (u.role === 'admin' ? db.workoutLogs : db.workoutLogs.filter((l) => l.clientId === u.id)),
  measurements: (db: Database, u: User) => (u.role === 'admin' ? db.measurements : db.measurements.filter((m) => m.clientId === u.id)),
  messages: (db: Database, u: User) => db.messages.filter((m) => canSeeMessage(u, m)),
  /** Sesiones visibles para el cliente: grupales abiertas o personales asignadas a él. */
  sessions: (db: Database, u: User) => u.role === 'admin' ? db.sessions
    : db.sessions.filter((s) => !s.cancelled && (s.modality === 'grupo' || s.clientId === u.id || db.bookings.some((b) => b.sessionId === s.id && b.clientId === u.id))),
  posts: (db: Database, u: User) => (u.role === 'admin' ? db.posts : db.posts.filter((p) => p.published)),
};

export function errorMessage(e: unknown): string {
  return e instanceof AppError ? e.message : 'Ha ocurrido un error inesperado.';
}
