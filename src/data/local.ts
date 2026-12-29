/**
 * MODO LOCAL (datos en el teléfono). Capa de servicio con AUTORIZACIÓN. Ninguna pantalla escribe directamente en el almacén:
 * todo pasa por aquí, y cada operación comprueba quién la ejecuta.
 *  - Solo existe UN administrador principal (el propietario).
 *  - Los clientes no pueden usar operaciones administrativas.
 *  - Cada cliente únicamente accede a sus propios datos.
 * Las funciones son async para poder sustituir el almacén local por un backend remoto
 * (ver docs/ARQUITECTURA.md) sin cambiar las pantallas.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { DEFAULT_MUSIC } from '../domain/models';
import type {
  AccountStatus, Ambience, Booking, BookingStatus, ClaimKind, ContentPost, Database, Enrollment, EnrollmentStatus, Exercise,
  Measurement, Message, MusicSettings, Payment, PaymentInfo, PaymentMethod, Preferences, PriceItem, Routine,
  TimerPreset, TrainingSession, User, WorkoutLog,
} from '../domain/models';
import { hashPassword, toHex, verifyPassword } from '../domain/crypto';
import { ENROLLMENT_FEE_CRC } from '../domain/money';
import * as Rules from '../domain/rules';
import type { VideoChecklist } from '../domain/videos';
import { monthlyRanking, shortName } from '../domain/ranking';
import { canSeeMessage, checkAudioPick, fail, type AudioPick, type PhotoPick, type VideoPick, type MyRank, type PodiumRow, type RegisterInput, type SocialProvider, type PhysioMessage, type PhysioThread, getPreferences, newId, norm, now, sanitize, type EnrollmentForm, type IssuedSecret, type PaymentInput, type SetupInput } from './common';
import { EXERCISES } from './seed';
import { getDb, initStore, mutate, wipeStore } from './store';


function requireAdmin(actor: User | null | undefined): User {
  if (!actor || actor.role !== 'admin') fail('Acceso restringido al administrador.');
  const fresh = getDb().users.find((u) => u.id === actor!.id);
  if (!fresh || fresh.role !== 'admin') fail('Acceso restringido al administrador.');
  return fresh!;
}
function requireClient(actor: User | null | undefined): User {
  const fresh = actor && getDb().users.find((u) => u.id === actor.id);
  if (!fresh || fresh.role !== 'client') fail('Sesión no válida.');
  if (fresh!.status !== 'active') fail('Tu cuenta no está activa. Contacta a tu entrenador.');
  return fresh!;
}
function requireUser(actor: User | null | undefined): User {
  const fresh = actor && getDb().users.find((u) => u.id === actor.id);
  if (!fresh) fail('Sesión no válida.');
  if (fresh!.role === 'client' && fresh!.status !== 'active') fail('Tu cuenta no está activa.');
  return fresh!;
}

function tempPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const bytes = Crypto.getRandomBytes(10);
  let out = '';
  for (let i = 0; i < 10; i++) out += i % 3 === 2 ? digits[bytes[i] % digits.length] : alphabet[bytes[i] % alphabet.length];
  return out;
}
const newSalt = () => toHex(Crypto.getRandomBytes(16));

// ======================= SESIÓN Y AUTENTICACIÓN =======================
const SESSION_KEY = 'farrach.session.v1';
const SESSION_DAYS = 30;

export const mode = 'local' as const;
export async function init(): Promise<void> { await initStore(); }
/** En modo local no hay servidor que sincronizar. */
export async function refresh(): Promise<void> {}
export function onSessionEnded(_cb: () => void): () => void { return () => {}; }

export const hasAdmin = () => getDb().users.some((u) => u.role === 'admin');

export async function setupAdmin(input: SetupInput): Promise<User> {
  if (hasAdmin()) fail('Ya existe un administrador principal.');
  if (!sanitize(input.name)) fail('Indica tu nombre.');
  if (!Rules.isEmail(input.email)) fail('Correo no válido.');
  const pwErr = Rules.passwordProblems(input.password);
  if (pwErr) fail(pwErr);
  const salt = newSalt();
  const user: User = {
    id: newId(), role: 'admin', email: norm(input.email), name: sanitize(input.name, 120), phone: sanitize(input.phone, 30),
    passwordHash: hashPassword(input.password, salt), salt, status: 'active', mustChangePassword: false,
    failedLogins: 0, createdAt: now(),
  };
  mutate((d) => { d.users.push(user); });
  await saveSession(user.id);
  return user;
}

export async function login(email: string, password: string): Promise<User> {
  const user = getDb().users.find((u) => u.email === norm(email));
  const generic = 'Correo o contraseña incorrectos.';
  if (!user) { hashPassword(password, '00'); fail(generic); } // tiempo similar aunque no exista
  const u = user!;
  if (u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now()) {
    fail(`Demasiados intentos. Inténtalo de nuevo después de las ${new Date(u.lockedUntil).toLocaleTimeString()}.`);
  }
  if (!verifyPassword(password, u.salt, u.passwordHash)) {
    const failed = u.failedLogins + 1;
    mutate((d) => {
      d.users = d.users.map((x) => x.id === u.id ? {
        ...x, failedLogins: failed >= Rules.MAX_FAILED_LOGINS ? 0 : failed,
        lockedUntil: failed >= Rules.MAX_FAILED_LOGINS ? new Date(Date.now() + Rules.LOCK_MINUTES * 60000).toISOString() : x.lockedUntil,
      } : x);
    });
    fail(generic);
  }
  if (u.role === 'client' && u.status === 'suspended') fail('Tu cuenta está suspendida. Contacta a tu entrenador.');
  if (u.role === 'client' && u.status === 'pending') fail('Tu inscripción aún no ha sido confirmada.');
  mutate((d) => { d.users = d.users.map((x) => (x.id === u.id ? { ...x, failedLogins: 0, lockedUntil: undefined } : x)); });
  await saveSession(u.id);
  return getDb().users.find((x) => x.id === u.id)!;
}

async function saveSession(userId: string) {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ userId, expiresAt: Date.now() + SESSION_DAYS * 86400000 }));
}
export async function restoreSession(): Promise<User | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as { userId: string; expiresAt: number };
    const u = getDb().users.find((x) => x.id === s.userId);
    if (!u || s.expiresAt < Date.now() || (u.role === 'client' && u.status !== 'active')) {
      await AsyncStorage.removeItem(SESSION_KEY);
      return null;
    }
    return u;
  } catch { return null; }
}
export async function logout() { await AsyncStorage.removeItem(SESSION_KEY); }

export async function changePassword(actor: User, current: string, next: string): Promise<void> {
  const u = requireUser(actor);
  if (!verifyPassword(current, u.salt, u.passwordHash)) fail('La contraseña actual no es correcta.');
  const err = Rules.passwordProblems(next);
  if (err) fail(err);
  const salt = newSalt();
  mutate((d) => { d.users = d.users.map((x) => (x.id === u.id ? { ...x, salt, passwordHash: hashPassword(next, salt), mustChangePassword: false } : x)); });
}

// ======================= INSCRIPCIONES (público) =======================
export async function submitEnrollment(f: EnrollmentForm): Promise<Enrollment> {
  if (sanitize(f.fullName).length < 3) fail('Indica tu nombre completo.');
  if (!Rules.isEmail(f.email)) fail('Correo electrónico no válido.');
  if (!Rules.isPhoneCR(f.phone)) fail('Teléfono no válido (8 dígitos, ej. 8888-8888).');
  if (!sanitize(f.goal)) fail('Cuéntanos tu objetivo deportivo.');
  if (sanitize(f.relevantInfo) && !f.consentGiven) fail('Para guardar tu información personal necesitamos tu consentimiento.');
  const email = norm(f.email);
  const db = getDb();
  if (db.users.some((u) => u.email === email)) fail('Ya existe una cuenta con este correo.');
  if (db.enrollments.some((e) => e.email === email && !['rechazada', 'confirmada'].includes(e.status))) {
    fail('Ya hay una solicitud en curso con este correo.');
  }
  const e: Enrollment = {
    id: newId(), fullName: sanitize(f.fullName, 120), email, phone: sanitize(f.phone, 30),
    goal: sanitize(f.goal, 500), experience: sanitize(f.experience, 500), modality: f.modality,
    relevantInfo: f.consentGiven ? sanitize(f.relevantInfo, 2000) : '', consentGiven: !!f.consentGiven,
    feeCRC: ENROLLMENT_FEE_CRC, status: 'solicitada', createdAt: now(), updatedAt: now(),
  };
  mutate((d) => { d.enrollments.push(e); });
  return e;
}

// ======================= ADMIN: INSCRIPCIONES Y CLIENTES =======================
export async function adminRegisterClient(actor: User, f: EnrollmentForm): Promise<Enrollment> {
  requireAdmin(actor);
  const e = await submitEnrollment(f);
  await setEnrollmentStatus(actor, e.id, 'pendiente_pago');
  return getDb().enrollments.find((x) => x.id === e.id)!;
}

export async function setEnrollmentStatus(actor: User, id: string, to: EnrollmentStatus): Promise<void> {
  const admin = requireAdmin(actor);
  const db = getDb();
  const e = db.enrollments.find((x) => x.id === id) ?? fail('Inscripción no encontrada.');
  const check = Rules.checkEnrollmentTransition(e!, to, db.payments, admin);
  if (!check.ok) fail(check.reason);
  mutate((d) => { d.enrollments = d.enrollments.map((x) => (x.id === id ? { ...x, status: to, updatedAt: now() } : x)); });
}

/**
 * Confirma la inscripción: exige estado "pagada" (pago confirmado), crea la cuenta del cliente
 * y devuelve la contraseña temporal para entregarla en persona o por un canal privado.
 */
/** Inscripción gratuita (cortesía): sin cobrar los ₡2.500. Solo el administrador; queda registrada. */
export async function grantFreeEnrollment(actor: User, id: string, reason: string): Promise<void> {
  requireAdmin(actor);
  const e = getDb().enrollments.find((x) => x.id === id) ?? fail('Inscripción no encontrada.');
  if (e!.status !== 'solicitada' && e!.status !== 'pendiente_pago') fail('Solo se puede dar como cortesía una inscripción solicitada o pendiente de pago.');
  mutate((d) => { d.enrollments = d.enrollments.map((x) => (x.id === id ? { ...x, free: true, freeReason: sanitize(reason, 200), status: 'pagada', updatedAt: now() } : x)); });
}

export async function confirmEnrollment(actor: User, id: string): Promise<IssuedSecret & { code: string }> {
  const admin = requireAdmin(actor);
  const db = getDb();
  const e = db.enrollments.find((x) => x.id === id) ?? fail('Inscripción no encontrada.');
  const check = Rules.checkEnrollmentTransition(e!, 'confirmada', db.payments, admin);
  if (!check.ok) fail(check.reason);
  if (db.users.some((u) => u.email === e!.email)) fail('Ya existe una cuenta con ese correo.');
  const pw = tempPassword();
  const salt = newSalt();
  const code = `FP-${new Date().getFullYear()}-${toHex(Crypto.getRandomBytes(3)).toUpperCase()}`;
  const user: User = {
    id: newId(), role: 'client', email: e!.email, name: e!.fullName, phone: e!.phone,
    passwordHash: hashPassword(pw, salt), salt, status: 'active', mustChangePassword: true, failedLogins: 0, createdAt: now(),
    profile: {
      goal: e!.goal, experience: e!.experience, modality: e!.modality, relevantInfo: e!.relevantInfo,
      consentGiven: e!.consentGiven, consentAt: e!.consentGiven ? e!.createdAt : undefined,
    },
  };
  mutate((d) => {
    d.users.push(user);
    d.enrollments = d.enrollments.map((x) => x.id === id ? { ...x, status: 'confirmada', userId: user.id, confirmationCode: code, confirmedAt: now(), updatedAt: now() } : x);
    d.payments = d.payments.map((p) => (p.enrollmentId === id ? { ...p, clientId: user.id } : p));
  });
  return { secret: pw, secretKind: 'temp_password', code };
}


export async function setClientStatus(actor: User, userId: string, status: AccountStatus): Promise<void> {
  requireAdmin(actor);
  const u = getDb().users.find((x) => x.id === userId);
  if (!u || u.role !== 'client') fail('Cliente no encontrado.');
  mutate((d) => { d.users = d.users.map((x) => (x.id === userId ? { ...x, status } : x)); });
}

// ======================= ELIMINACIÓN DE CUENTAS =======================
const DELETED = 'Cliente eliminado';

/**
 * Elimina un cliente y sus datos personales: perfil, entrenamientos, medidas, reservas, mensajes y
 * preferencias. Los pagos y la inscripción se conservan ANONIMIZADOS (importe y fecha) para la contabilidad.
 */
function purgeClient(d: Database, clientId: string) {
  d.users = d.users.filter((u) => u.id !== clientId);
  d.workoutLogs = d.workoutLogs.filter((l) => l.clientId !== clientId);
  d.measurements = d.measurements.filter((m) => m.clientId !== clientId);
  d.bookings = d.bookings.filter((b) => b.clientId !== clientId);
  d.messages = d.messages.filter((m) => m.fromId !== clientId && m.toId !== clientId)
    .map((m) => (m.readBy.includes(clientId) ? { ...m, readBy: m.readBy.filter((x) => x !== clientId) } : m));
  d.routines = d.routines.map((r) => (r.clientIds.includes(clientId) ? { ...r, clientIds: r.clientIds.filter((x) => x !== clientId) } : r));
  d.sessions = d.sessions.map((s) => (s.clientId === clientId ? { ...s, clientId: undefined } : s));
  const enrollmentIds = new Set(d.enrollments.filter((e) => e.userId === clientId).map((e) => e.id));
  d.enrollments = d.enrollments.map((e) => enrollmentIds.has(e.id) ? {
    ...e, fullName: DELETED, email: '', phone: '', goal: '', experience: '', relevantInfo: '', consentGiven: false, userId: undefined, updatedAt: now(),
  } : e);
  d.payments = d.payments.map((p) => (p.clientId === clientId || (p.enrollmentId && enrollmentIds.has(p.enrollmentId))
    ? { ...p, clientId: undefined, payerName: DELETED, reference: '', notes: '' } : p));
  const { [clientId]: _removed, ...prefs } = d.preferences;
  d.preferences = prefs;
}

/** El administrador elimina a un cliente. */
export async function adminDeleteClient(actor: User, clientId: string): Promise<void> {
  requireAdmin(actor);
  const c = getDb().users.find((u) => u.id === clientId);
  if (!c || c.role !== 'client') fail('Cliente no encontrado.');
  mutate((d) => purgeClient(d, clientId));
}

/**
 * Eliminación de la propia cuenta (requisito de Google Play). Exige la contraseña.
 * - Cliente: se borran sus datos personales.
 * - Administrador: se borran TODOS los datos de la app en este dispositivo.
 */
export async function deleteMyAccount(actor: User, password: string): Promise<void> {
  const u = getDb().users.find((x) => x.id === actor.id) ?? fail('Sesión no válida.');
  if (!verifyPassword(password, u!.salt, u!.passwordHash)) fail('La contraseña no es correcta.');
  if (u!.role === 'admin') {
    await wipeStore();
  } else {
    mutate((d) => purgeClient(d, u!.id));
    await logout();
  }
}

export async function resetClientPassword(actor: User, userId: string): Promise<IssuedSecret> {
  requireAdmin(actor);
  const u = getDb().users.find((x) => x.id === userId);
  if (!u || u.role !== 'client') fail('Cliente no encontrado.');
  const pw = tempPassword(); const salt = newSalt();
  mutate((d) => { d.users = d.users.map((x) => x.id === userId ? { ...x, salt, passwordHash: hashPassword(pw, salt), mustChangePassword: true, failedLogins: 0, lockedUntil: undefined } : x); });
  return { secret: pw, secretKind: 'temp_password' };
}

export async function updateClient(actor: User, userId: string, patch: Partial<Pick<User, 'name' | 'phone'>> & { profile?: Partial<NonNullable<User['profile']>> }) {
  requireAdmin(actor);
  mutate((d) => {
    d.users = d.users.map((x) => x.id === userId && x.role === 'client' ? {
      ...x, name: patch.name != null ? sanitize(patch.name, 120) : x.name, phone: patch.phone != null ? sanitize(patch.phone, 30) : x.phone,
      profile: x.profile ? { ...x.profile, ...patch.profile } : x.profile,
    } : x);
  });
}

// ======================= PAGOS =======================
/** Registra un pago manual (queda "registrado"; NO cuenta hasta que se confirme). */
export async function recordPayment(actor: User, p: PaymentInput): Promise<Payment> {
  const admin = requireAdmin(actor);
  if (!Number.isInteger(p.amountCRC) || p.amountCRC <= 0) fail('Importe no válido.');
  if (isNaN(new Date(p.paidAt).getTime())) fail('Fecha de pago no válida.');
  if (p.enrollmentId && !getDb().enrollments.some((e) => e.id === p.enrollmentId)) fail('Inscripción no encontrada.');
  const pay: Payment = {
    id: newId(), enrollmentId: p.enrollmentId, clientId: p.clientId, payerName: sanitize(p.payerName, 120), concept: p.concept,
    amountCRC: p.amountCRC, method: p.method, reference: sanitize(p.reference, 120), paidAt: new Date(p.paidAt).toISOString(),
    status: 'registrado', provider: 'manual', recordedBy: admin.id, createdAt: now(), notes: sanitize(p.notes, 500),
  };
  mutate((d) => { d.payments.push(pay); });
  return pay;
}

/** Confirma un pago (verificado por el admin). Si cubre la inscripción, ésta pasa a "pagada". */
export async function confirmPayment(actor: User, paymentId: string): Promise<void> {
  const admin = requireAdmin(actor);
  const p = getDb().payments.find((x) => x.id === paymentId) ?? fail('Pago no encontrado.');
  if (p!.status !== 'registrado') fail('Solo se pueden confirmar pagos registrados.');
  mutate((d) => { d.payments = d.payments.map((x) => (x.id === paymentId ? { ...x, status: 'confirmado', confirmedBy: admin.id, confirmedAt: now() } : x)); });
  if (p!.enrollmentId) {
    const db = getDb();
    const e = db.enrollments.find((x) => x.id === p!.enrollmentId)!;
    if (e.status === 'solicitada') await setEnrollmentStatus(admin, e.id, 'pendiente_pago');
    const e2 = getDb().enrollments.find((x) => x.id === e.id)!;
    if (e2.status === 'pendiente_pago' && Rules.isEnrollmentFeeCovered(e2, getDb().payments)) await setEnrollmentStatus(admin, e.id, 'pagada');
  }
}

export async function voidPayment(actor: User, paymentId: string): Promise<void> {
  requireAdmin(actor);
  mutate((d) => { d.payments = d.payments.map((x) => (x.id === paymentId ? { ...x, status: 'anulado' } : x)); });
}

// ======================= PRECIOS (definidos por el admin) =======================
export async function upsertPrice(actor: User, p: Omit<PriceItem, 'id'> & { id?: string }) {
  requireAdmin(actor);
  if (!sanitize(p.name)) fail('Nombre requerido.');
  if (!Number.isInteger(p.amountCRC) || p.amountCRC < 0) fail('Importe no válido.');
  const item: PriceItem = { ...p, id: p.id ?? newId(), name: sanitize(p.name, 120), description: sanitize(p.description, 500) };
  mutate((d) => { d.prices = p.id ? d.prices.map((x) => (x.id === p.id ? item : x)) : [...d.prices, item]; });
}
export async function deletePrice(actor: User, id: string) {
  requireAdmin(actor);
  mutate((d) => { d.prices = d.prices.filter((x) => x.id !== id); });
}

// ======================= PAGO CON TARJETA =======================
function checkedPaymentInfo(p: PaymentInfo): PaymentInfo {
  try { return Rules.normalizePaymentInfo(p); } catch (e) { return fail((e as Error).message); }
}
export async function getPaymentInfo(): Promise<PaymentInfo> {
  const p = getDb().paymentInfo as Partial<PaymentInfo> | undefined;
  return { cardPaymentUrl: p?.cardPaymentUrl ?? '' };
}
export async function setPaymentInfo(actor: User, p: PaymentInfo): Promise<void> {
  requireAdmin(actor);
  const info = checkedPaymentInfo(p);
  mutate((d) => { d.paymentInfo = info; });
}

// ======================= AVISO DE PAGO (ASISTENTE) =======================
const ONLINE = 'Esta función necesita el servidor en línea.';
export const socialProviders = async (): Promise<SocialProvider[]> => [];
export async function startSocial(_p: SocialProvider): Promise<void> { fail(ONLINE); }
export async function finishSocial(_c: string): Promise<User> { return fail(ONLINE); }
export const hasPassword = async (): Promise<boolean> => true;
export async function completeAccount(_f: { username: string; fullName: string; consent: boolean }): Promise<void> { fail(ONLINE); }
export const physioPings = async (): Promise<import('../domain/clientNotices').PhysioPing[]> => [];
export const physioName = async (): Promise<string | null> => null;
export async function physioChat(_id: string): Promise<PhysioMessage[]> { return []; }
export async function physioThreads(): Promise<PhysioThread[]> { return []; }
export async function physioSend(_b: string, _id?: string, _c = false): Promise<void> { fail(ONLINE); }
export async function physioMarkRead(_id?: string): Promise<void> {}
export async function physioDeleteChat(): Promise<void> { fail(ONLINE); }
export async function createPhysioInvite(_a: User, _e: string): Promise<string> { return fail(ONLINE); }
export async function removePhysio(_a: User): Promise<void> { fail(ONLINE); }
export async function registerPhysio(_f: { fullName: string; email: string; code: string; password: string }): Promise<User> { return fail(ONLINE); }
export async function reportPayment(_p: { receipt?: string; photo?: string; kind: ClaimKind }): Promise<'avisado' | 'ya_confirmado'> { return fail(ONLINE); }
export async function uploadReceipt(_actor: User, _pick: PhotoPick): Promise<string> { return fail(ONLINE); }
export async function receiptUrl(_path: string): Promise<string> { return fail(ONLINE); }
export async function setInstagram(_actor: User, _username: string): Promise<void> { return fail(ONLINE); }
export async function setMonthlyFee(_actor: User, _amountCRC: number): Promise<void> { return fail(ONLINE); }
export async function confirmMonth(_actor: User, _clientId: string, _pay: { amountCRC: number; method: PaymentMethod; reference: string } | null): Promise<string> { return fail(ONLINE); }
export async function uploadExerciseVideo(_actor: User, _exerciseId: string, _pick: VideoPick): Promise<void> { return fail(ONLINE); }
export async function approveExerciseVideo(_actor: User, _id: string, _checklist: VideoChecklist, _validatedBy: string, _notes: string): Promise<void> { return fail(ONLINE); }
export async function setExerciseVideoLive(_actor: User, _id: string, _live: boolean): Promise<void> { return fail(ONLINE); }
export async function deleteExerciseVideo(_actor: User, _id: string): Promise<void> { return fail(ONLINE); }
export async function exerciseVideoUrl(_path: string): Promise<string> { return fail(ONLINE); }
export async function rejectClaim(_actor: User, _claimId: string): Promise<void> { return fail(ONLINE); }

// ======================= PAGO CON TARJETA (TILOPAY) =======================
export async function cardGatewayEnabled(): Promise<boolean> { return false; }
export async function paypalStatus(): Promise<{ amount: string; currency: string } | null> { return null; }
export async function startPaypalPayment(_enrollmentId: string): Promise<string> {
  return fail('El pago con PayPal necesita el servidor en línea.');
}
export async function startCardPayment(_enrollmentId: string): Promise<string> {
  return fail('El pago con tarjeta necesita el servidor en línea.');
}

// ======================= REGISTRO PROPIO Y PODIO =======================
export async function registerAccount(_f: RegisterInput): Promise<User> {
  return fail('Crear tu cuenta necesita el servidor en línea.');
}
export async function monthlyPodium(month: string): Promise<PodiumRow[]> {
  const d = getDb();
  const rows = monthlyRanking({ month, clients: d.users.filter((x) => x.role === 'client' && x.status === 'active'), sessions: d.sessions, bookings: d.bookings, logs: d.workoutLogs, measurements: d.measurements });
  return rows.filter((r) => r.points > 0 && r.place <= 3).map((r) => ({ place: r.place, name: shortName(r.name), points: r.points, attendances: r.attendances, workoutDays: r.workoutDays, sets: r.sets }));
}

// ======================= RANKING =======================
export async function myMonthlyRank(actor: User, month: string): Promise<MyRank | null> {
  const u = requireUser(actor);
  const d = getDb();
  const rows = monthlyRanking({ month, clients: d.users.filter((x) => x.role === 'client' && x.status === 'active'), sessions: d.sessions, bookings: d.bookings, logs: d.workoutLogs, measurements: d.measurements });
  const r = rows.find((x) => x.clientId === u.id);
  return r ? { place: r.place, points: r.points, participants: rows.length, attendances: r.attendances, workoutDays: r.workoutDays, sets: r.sets, measurementDays: r.measurementDays } : null;
}

// ======================= MÚSICA =======================
export async function getMusicSettings(): Promise<MusicSettings> {
  return getDb().music ?? DEFAULT_MUSIC;
}
export async function setMusicSettings(actor: User, m: MusicSettings): Promise<void> {
  requireAdmin(actor);
  let clean: MusicSettings;
  try { clean = Rules.normalizeMusicSettings(m, { allowFile: true }); } catch (e) { return fail((e as Error).message); }
  mutate((d) => { d.music = clean; });
}
/** Copia el audio elegido a la memoria de la app (sobrevive a la limpieza de la caché). Devuelve la fuente. */
export async function uploadMusicFile(actor: User, ambience: Ambience, pick: AudioPick): Promise<string> {
  requireAdmin(actor);
  const ext = checkAudioPick(pick);
  if (Platform.OS === 'web') fail('En la versión web sin servidor no se pueden guardar archivos: usa un enlace https://.');
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, 'musica');
  if (!dir.exists) dir.create();
  const dest = new File(dir, `${ambience}-${Date.now()}.${ext}`);
  await new File(pick.uri).copy(dest);
  return dest.uri;
}
export function resolveMusicSource(source: string): string | null {
  return /^(https|file):\/\//.test(source) ? source : null;
}

// ======================= CONTENIDO DE ENTRENAMIENTO =======================
export async function upsertExercise(actor: User, e: Exercise) {
  requireAdmin(actor);
  if (!sanitize(e.name)) fail('Nombre requerido.');
  mutate((d) => { d.exercises = d.exercises.some((x) => x.id === e.id) ? d.exercises.map((x) => (x.id === e.id ? e : x)) : [...d.exercises, e]; });
}
/** Añade los ejercicios del catálogo de la app que faltan en la biblioteca (no cambia los existentes). */
export async function addCatalogExercises(actor: User): Promise<number> {
  requireAdmin(actor);
  const have = new Set(getDb().exercises.map((e) => e.id));
  const missing = EXERCISES.filter((e) => !have.has(e.id));
  if (!missing.length) return 0;
  mutate((d) => {
    const have = new Set(d.exercises.map((e) => e.id));
    d.exercises = [...d.exercises, ...missing.filter((e) => !have.has(e.id))];
  });
  return missing.length;
}
export async function deleteExercise(actor: User, id: string) {
  requireAdmin(actor);
  if (getDb().routines.some((r) => r.items.some((i) => i.exerciseId === id))) fail('El ejercicio está en uso en alguna rutina.');
  mutate((d) => { d.exercises = d.exercises.filter((x) => x.id !== id); });
}
export async function upsertRoutine(actor: User, r: Routine) {
  requireAdmin(actor);
  if (!sanitize(r.name)) fail('La rutina necesita un nombre.');
  const item = { ...r, updatedAt: now() };
  mutate((d) => { d.routines = d.routines.some((x) => x.id === r.id) ? d.routines.map((x) => (x.id === r.id ? item : x)) : [...d.routines, item]; });
}
export async function deleteRoutine(actor: User, id: string) {
  requireAdmin(actor);
  mutate((d) => { d.routines = d.routines.filter((x) => x.id !== id); });
}
export async function upsertTimerPreset(actor: User, t: TimerPreset) {
  requireAdmin(actor);
  mutate((d) => { d.timerPresets = d.timerPresets.some((x) => x.id === t.id) ? d.timerPresets.map((x) => (x.id === t.id ? t : x)) : [...d.timerPresets, t]; });
}
export async function deleteTimerPreset(actor: User, id: string) {
  requireAdmin(actor);
  mutate((d) => { d.timerPresets = d.timerPresets.filter((x) => x.id !== id); });
}
export async function upsertPost(actor: User, p: ContentPost) {
  requireAdmin(actor);
  mutate((d) => { d.posts = d.posts.some((x) => x.id === p.id) ? d.posts.map((x) => (x.id === p.id ? p : x)) : [p, ...d.posts]; });
}
export async function deletePost(actor: User, id: string) {
  requireAdmin(actor);
  mutate((d) => { d.posts = d.posts.filter((x) => x.id !== id); });
}

// ======================= SESIONES Y RESERVAS =======================
export async function upsertSession(actor: User, s: TrainingSession) {
  requireAdmin(actor);
  if (isNaN(new Date(s.startsAt).getTime())) fail('Fecha u hora no válida.');
  const existing = getDb().sessions.find((x) => x.id === s.id);
  const capacity = Rules.clampCapacity(s.modality, s.capacity);
  if (existing) {
    const check = Rules.canSetCapacity({ ...s, capacity }, capacity, getDb().bookings);
    if (!check.ok) fail(check.reason);
  }
  const item = { ...s, capacity, title: sanitize(s.title, 120) || 'Sesión' };
  mutate((d) => { d.sessions = existing ? d.sessions.map((x) => (x.id === s.id ? item : x)) : [...d.sessions, item]; });
  if (!existing && s.modality === 'personal' && s.clientId) await adminBook(actor, item.id, s.clientId);
}
export async function cancelSession(actor: User, id: string) {
  requireAdmin(actor);
  mutate((d) => {
    d.sessions = d.sessions.map((x) => (x.id === id ? { ...x, cancelled: true } : x));
    d.bookings = d.bookings.map((b) => (b.sessionId === id && b.status === 'reservada' ? { ...b, status: 'cancelada' } : b));
  });
}

function book(sessionId: string, client: User) {
  const db = getDb();
  const s = db.sessions.find((x) => x.id === sessionId) ?? fail('Sesión no encontrada.');
  const check = Rules.canBook(s!, client, db.bookings, Date.now());
  if (!check.ok) fail(check.reason);
  const b: Booking = { id: newId(), sessionId, clientId: client.id, status: 'reservada', createdAt: now() };
  mutate((d) => { d.bookings.push(b); });
  return b;
}
export async function bookSession(actor: User, sessionId: string) { return book(sessionId, requireClient(actor)); }
export async function adminBook(actor: User, sessionId: string, clientId: string) {
  requireAdmin(actor);
  const c = getDb().users.find((u) => u.id === clientId);
  return book(sessionId, c!);
}
export async function cancelBooking(actor: User, bookingId: string) {
  const u = requireUser(actor);
  const b = getDb().bookings.find((x) => x.id === bookingId) ?? fail('Reserva no encontrada.');
  if (u.role !== 'admin' && b!.clientId !== u.id) fail('No puedes modificar esta reserva.');
  mutate((d) => { d.bookings = d.bookings.map((x) => (x.id === bookingId ? { ...x, status: 'cancelada' } : x)); });
}
export async function setAttendance(actor: User, bookingId: string, status: Extract<BookingStatus, 'asistio' | 'no_asistio' | 'reservada'>) {
  requireAdmin(actor);
  mutate((d) => { d.bookings = d.bookings.map((x) => (x.id === bookingId ? { ...x, status } : x)); });
}

// ======================= PROGRESO =======================
export async function saveWorkoutLog(actor: User, log: Omit<WorkoutLog, 'id' | 'clientId'> & { id?: string }) {
  const u = requireClient(actor);
  const item: WorkoutLog = { ...log, id: log.id ?? newId(), clientId: u.id, notes: sanitize(log.notes, 1000) };
  mutate((d) => {
    const exists = d.workoutLogs.find((x) => x.id === item.id);
    if (exists && exists.clientId !== u.id) fail('No autorizado.');
    d.workoutLogs = exists ? d.workoutLogs.map((x) => (x.id === item.id ? item : x)) : [...d.workoutLogs, item];
  });
  return item;
}
export async function addMeasurement(actor: User, m: Omit<Measurement, 'id' | 'clientId'>, clientId?: string) {
  const u = requireUser(actor);
  const target = u.role === 'admin' ? clientId ?? fail('Cliente requerido.') : u.id;
  const item: Measurement = { ...m, id: newId(), clientId: target!, notes: sanitize(m.notes, 500) };
  mutate((d) => { d.measurements.push(item); });
}

// ======================= MENSAJES =======================
export async function sendMessage(actor: User, toId: string, body: string) {
  const u = requireUser(actor);
  const text = sanitize(body, 2000);
  if (!text) fail('Escribe un mensaje.');
  const db = getDb();
  if (u.role === 'client') {
    const admin = db.users.find((x) => x.role === 'admin');
    if (!admin || toId !== admin.id) fail('Solo puedes escribir a tu entrenador.');
  } else if (!db.users.some((x) => x.id === toId && x.role === 'client')) fail('Destinatario no válido.');
  const msg: Message = { id: newId(), fromId: u.id, toId, body: text, createdAt: now(), readBy: [u.id] };
  mutate((d) => { d.messages.push(msg); });
}
export async function markRead(actor: User, ids: string[]) {
  const u = requireUser(actor);
  const set = new Set(ids);
  mutate((d) => {
    d.messages = d.messages.map((m) => set.has(m.id) && canSeeMessage(u, m) && !m.readBy.includes(u.id) ? { ...m, readBy: [...m.readBy, u.id] } : m);
  });
}

// ======================= PREFERENCIAS =======================
export async function setPreferences(actor: User, patch: Partial<Preferences>) {
  const u = requireUser(actor);
  mutate((d) => { d.preferences[u.id] = { ...getPreferences(u.id), ...patch }; });
}

// ======================= SOLO EN MODO EN LÍNEA =======================
const onlineOnly = (): never => fail('Disponible solo cuando la app está conectada al servidor.');
export async function activateAccount(_email: string, _code: string, _password: string): Promise<User> { return onlineOnly(); }
export async function redeemResetCode(_email: string, _code: string, _password: string): Promise<void> { onlineOnly(); }
export async function newActivationCode(_actor: User, _enrollmentId: string): Promise<IssuedSecret> { return onlineOnly(); }

export async function signupExtras(): Promise<boolean> { return false; }
