/**
 * MODO EN LÍNEA (Supabase). Mismas funciones que local.ts, pero los datos viven en el servidor.
 *
 * La seguridad NO depende de este archivo: la aplican las políticas RLS y las funciones del servidor
 * (supabase/migrations). Aquí solo se repiten algunas comprobaciones para dar mensajes claros antes de
 * llamar al servidor.
 *
 * La app sigue leyendo de la base en memoria (store.ts) con useDb(): aquí se llena esa base con lo que
 * el servidor deja ver al usuario y se actualiza tras cada cambio, al volver a la app y en tiempo real.
 */
import { AppState, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import type { RealtimeChannel, User as AuthUser } from '@supabase/supabase-js';
import { DEFAULT_MUSIC } from '../domain/models';
import type {
  AccountStatus, Ambience, Booking, BookingStatus, CardOrder, ClaimKind, PaymentClaim, PaymentMethod, ContentPost, Database, Enrollment, EnrollmentStatus, Exercise, ExerciseVideo,
  Measurement, Message, MusicSettings, Payment, PaymentInfo, Preferences, PriceItem, Routine, TimerPreset, TrainingSession, User, WorkoutLog,
} from '../domain/models';
import { ENROLLMENT_FEE_CRC } from '../domain/money';
import { parseInstagram } from '../domain/instagram';
import * as Rules from '../domain/rules';
import { checkVideo, type VideoChecklist } from '../domain/videos';
import type { PhysioPing } from '../domain/clientNotices';
import { AUTH_SETTINGS_URL, CARD_FUNCTION_URL, PAYPAL_FUNCTION_URL, PUBLIC_KEY, supabase } from './backend';
import { AppError, checkAudioPick, checkPhotoPick, fail, type AudioPick, type PhotoPick, type VideoPick, type MyRank, type PodiumRow, type RegisterInput, type SocialProvider, type PhysioMessage, type PhysioThread, getPreferences, newId, norm, now, sanitize, type EnrollmentForm, type IssuedSecret, type PaymentInput, type SetupInput } from './common';
import { EXERCISES, ROUTINE_TEMPLATES, TIMER_PRESETS } from './seed';
import { getDb, initMemoryStore, mutate, replaceDb, resetCache } from './store';

export const mode = 'remote' as const;

// ======================= ERRORES =======================
type ServerError = { message?: string; code?: string; status?: number; name?: string } | null | undefined;

const OUTDATED = 'Tu servidor necesita la actualización: en Supabase → SQL Editor pega supabase/actualizar_servidor.sql y pulsa Run.';

/** Convierte un error del servidor en un mensaje para la persona. */
function toAppError(e: ServerError): AppError {
  const msg = e?.message ?? '';
  const code = e?.code ?? '';
  if (/Failed to fetch|Network request failed|NetworkError|fetch failed|Load failed/i.test(msg)) {
    return new AppError('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.');
  }
  if (code === 'P0001' && msg) return new AppError(msg); // mensajes propios de las funciones del servidor (en español)
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42883') {
    return new AppError(OUTDATED);
  }
  if (/Invalid login credentials/i.test(msg)) return new AppError('Correo o contraseña incorrectos.');
  if (/Email not confirmed/i.test(msg)) return new AppError('Confirma tu correo con el enlace que te enviamos y vuelve a intentarlo.');
  if (e?.status === 429 || /rate limit|too many/i.test(msg)) return new AppError('Demasiados intentos. Espera unos minutos y vuelve a intentarlo.');
  if (/should be different/i.test(msg)) return new AppError('La nueva contraseña debe ser distinta de la actual.');
  if (/Password should be|weak password/i.test(msg)) return new AppError('La contraseña no cumple los requisitos de seguridad.');
  if (/Database error saving new user/i.test(msg)) return new AppError('No se pudo crear la cuenta: revisa el código y el correo.');
  if (/already registered|already exists/i.test(msg)) return new AppError('Ya existe una cuenta con este correo.');
  if (code === '23505') return new AppError('Ya existe un registro con esos datos.');
  if (code === '23514' || code === '22P02') return new AppError('Algún dato no es válido.');
  if (code === '42501' || /row-level security/i.test(msg)) return new AppError('No tienes permiso para esta acción.');
  return new AppError('Ha ocurrido un error en el servidor. Inténtalo de nuevo.');
}

async function call<T>(p: PromiseLike<{ data: T; error: ServerError }>): Promise<T> {
  let res: { data: T; error: ServerError };
  try { res = await p; } catch (e) { throw toAppError(e as ServerError); }
  if (res.error) throw toAppError(res.error);
  return res.data;
}
const rpc = <T = unknown>(fn: string, args?: Record<string, unknown>) => call<T>(supabase().rpc(fn, args) as unknown as PromiseLike<{ data: T; error: ServerError }>);

// ======================= CONVERSIÓN servidor ⇄ app =======================
type Row = Record<string, any>;
const iso = (v: unknown): string => (v ? new Date(String(v)).toISOString() : '');
const opt = <T>(v: T | null | undefined): T | undefined => (v == null ? undefined : v);
const num = (v: unknown): number | undefined => (v == null ? undefined : Number(v));

const toUser = (r: Row): User => ({
  id: r.id, role: r.role, email: r.email, name: Rules.shownName(r.name), phone: r.phone ?? '',
  passwordHash: '', salt: '', status: r.status, mustChangePassword: false, failedLogins: 0, createdAt: iso(r.created_at),
  profile: r.role === 'client' ? {
    goal: r.goal ?? '', experience: r.experience ?? '', modality: r.modality, relevantInfo: r.relevant_info ?? '',
    consentGiven: !!r.consent_given, consentAt: r.consent_at ? iso(r.consent_at) : undefined,
  } : undefined,
  paidUntil: r.role === 'client' && r.paid_until ? iso(r.paid_until) : undefined,
  username: r.username ?? undefined, partnerUsername: r.partner_username ?? undefined,
  incomplete: r.role === 'client' && 'username' in r && (!r.username || !r.consent_given), // sin la columna: servidor sin actualizar
});
const toEnrollment = (r: Row): Enrollment => ({
  id: r.id, fullName: Rules.shownName(r.full_name), email: r.email, phone: r.phone, goal: r.goal, experience: r.experience,
  modality: r.modality, relevantInfo: r.relevant_info, consentGiven: !!r.consent_given, feeCRC: r.fee_crc, status: r.status,
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at), userId: opt(r.user_id),
  confirmationCode: opt(r.confirmation_code), confirmedAt: r.confirmed_at ? iso(r.confirmed_at) : undefined,
  free: !!r.free, freeReason: r.free_reason ?? '',
});
const toPayment = (r: Row): Payment => ({
  id: r.id, enrollmentId: opt(r.enrollment_id), clientId: opt(r.client_id), payerName: Rules.shownName(r.payer_name), concept: r.concept,
  amountCRC: r.amount_crc, method: r.method, reference: r.reference, paidAt: iso(r.paid_at), status: r.status,
  provider: r.provider, recordedBy: r.recorded_by ?? '', confirmedBy: opt(r.confirmed_by),
  confirmedAt: r.confirmed_at ? iso(r.confirmed_at) : undefined, createdAt: iso(r.created_at), notes: r.notes,
  providerTx: opt(r.provider_tx), authCode: r.auth_code ?? '', cardBrand: r.card_brand ?? '', cardLast4: r.card_last4 ?? '',
});
const toPrice = (r: Row): PriceItem => ({ id: r.id, name: r.name, description: r.description, amountCRC: r.amount_crc, active: r.active });
const toExercise = (r: Row): Exercise => ({
  id: r.id, name: r.name, area: r.area, category: r.category, level: r.level, equipment: r.equipment, muscles: r.muscles,
  instructions: r.instructions ?? [], safety: r.safety ?? [],
});
const fromExercise = (e: Exercise) => ({
  id: e.id, name: sanitize(e.name, 120), area: e.area, category: e.category, level: e.level, equipment: e.equipment,
  muscles: e.muscles, instructions: e.instructions, safety: e.safety,
});
const toPreset = (r: Row): TimerPreset => ({
  id: r.id, name: r.name, prepSec: r.prep_sec, workSec: r.work_sec, restSec: r.rest_sec, cycles: r.cycles,
  exercises: r.exercises ?? [], sounds: r.sounds, music: r.music,
});
const fromPreset = (t: TimerPreset) => ({
  id: t.id, name: sanitize(t.name, 120), prep_sec: t.prepSec, work_sec: t.workSec, rest_sec: t.restSec, cycles: t.cycles,
  exercises: t.exercises, sounds: t.sounds, music: t.music,
});
const fromRoutine = (r: Routine) => ({
  id: r.id, name: sanitize(r.name, 120), area: r.area, description: sanitize(r.description, 2000), items: r.items,
  timer_preset_id: r.timerPresetId ?? null, updated_at: now(),
});
const toPost = (r: Row): ContentPost => ({ id: r.id, title: r.title, body: r.body, area: r.area, published: r.published, createdAt: iso(r.created_at) });
const toSession = (r: Row): TrainingSession => ({
  id: r.id, title: r.title, modality: r.modality, area: r.area, startsAt: iso(r.starts_at), durationMin: r.duration_min,
  capacity: r.capacity, location: r.location, notes: r.notes, clientId: opt(r.client_id), cancelled: !!r.cancelled,
});
const toBooking = (r: Row): Booking => ({ id: r.id, sessionId: r.session_id, clientId: r.client_id, status: r.status, createdAt: iso(r.created_at), seats: r.seats ?? 1 });
const toLog = (r: Row): WorkoutLog => ({
  id: r.id, clientId: r.client_id, routineId: opt(r.routine_id), title: r.title, date: iso(r.date), entries: r.entries ?? [],
  completed: !!r.completed, durationSec: opt(r.duration_sec), rpe: opt(r.rpe), notes: r.notes,
});
const toMeasurement = (r: Row): Measurement => ({
  id: r.id, clientId: r.client_id, date: iso(r.date), weightKg: num(r.weight_kg), bodyFatPct: num(r.body_fat_pct),
  waistCm: num(r.waist_cm), chestCm: num(r.chest_cm), armCm: num(r.arm_cm), thighCm: num(r.thigh_cm), notes: r.notes,
});

const toCardOrder = (r: Row): CardOrder => ({
  id: r.id, provider: r.provider === 'paypal' ? 'paypal' : 'tilopay', expectedAmount: r.expected_amount == null ? undefined : Number(r.expected_amount),
  expectedCurrency: r.expected_currency ?? 'CRC', enrollmentId: r.enrollment_id, orderNumber: r.order_number, amountCRC: r.amount_crc, status: r.status, txId: opt(r.tx_id),
  authCode: r.auth_code ?? '', cardBrand: r.card_brand ?? '', cardLast4: r.card_last4 ?? '', message: r.message ?? '',
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});
const MUSIC_COL: Record<Ambience, string> = { preparacion: 'prep', entrenamiento: 'train', finalizacion: 'finish' };
const toMusic = (r: Row): MusicSettings => ({
  enabled: r.enabled !== false,
  tracks: {
    preparacion: { title: r.prep_title ?? '', source: r.prep_source ?? '' },
    entrenamiento: { title: r.train_title ?? '', source: r.train_source ?? '' },
    finalizacion: { title: r.finish_title ?? '', source: r.finish_source ?? '' },
  },
});

// ======================= SINCRONIZACIÓN =======================
type Table = 'profiles' | 'enrollments' | 'payments' | 'prices' | 'exercises' | 'timer_presets' | 'routines' | 'posts'
  | 'sessions' | 'bookings' | 'workout_logs' | 'measurements' | 'messages' | 'preferences' | 'music' | 'card_orders' | 'payment_claims' | 'billing' | 'exercise_videos';
const ALL: Table[] = ['profiles', 'enrollments', 'payments', 'prices', 'exercises', 'timer_presets', 'routines', 'posts',
  'sessions', 'bookings', 'workout_logs', 'measurements', 'messages', 'preferences', 'music', 'card_orders', 'payment_claims', 'billing', 'exercise_videos'];

let me: User | null = null;
let adminExists = false;

/** Lee una tabla completa (en páginas de 1000 filas, el máximo de la API). RLS filtra lo que no corresponde. */
async function fetchAll(table: string, select = '*', order?: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase().from(table).select(select).range(from, from + 999);
    if (order) q = q.order(order, { ascending: true });
    const page = await call<Row[]>(q as unknown as PromiseLike<{ data: Row[]; error: ServerError }>);
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function load(table: Table): Promise<Partial<Database>> {
  switch (table) {
    case 'profiles': return { users: (await fetchAll('profiles')).map(toUser) };
    case 'enrollments': return { enrollments: (await fetchAll('enrollments')).map(toEnrollment) };
    case 'payments': return { payments: (await fetchAll('payments')).map(toPayment) };
    case 'prices': return { prices: (await fetchAll('prices')).map(toPrice) };
    case 'exercises': return { exercises: (await fetchAll('exercises', '*', 'id')).map(toExercise) };
    case 'timer_presets': return { timerPresets: (await fetchAll('timer_presets', '*', 'id')).map(toPreset) };
    case 'routines': {
      const [rs, as] = await Promise.all([fetchAll('routines'), fetchAll('routine_assignments')]);
      return {
        routines: rs.map((r): Routine => ({
          id: r.id, name: r.name, area: r.area, description: r.description, items: r.items ?? [], timerPresetId: opt(r.timer_preset_id),
          updatedAt: iso(r.updated_at), clientIds: as.filter((a) => a.routine_id === r.id).map((a) => a.client_id),
        })),
      };
    }
    case 'posts': return { posts: (await fetchAll('posts')).map(toPost).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
    case 'sessions': return { sessions: (await fetchAll('sessions')).map(toSession) };
    case 'bookings': {
      const own = (await fetchAll('bookings')).map(toBooking);
      if (me?.role === 'admin') return { bookings: own };
      // El cliente solo ve SUS reservas. Para mostrar las plazas libres se añaden reservas anónimas que
      // representan las de otras personas (sin ningún dato suyo): nunca aparecen en "Mis reservas".
      const occ = await rpc<{ session_id: string; booked: number }[]>('session_occupancy');
      const others: Booking[] = [];
      for (const o of occ ?? []) {
        const mine = own.filter((b) => b.sessionId === o.session_id && b.status !== 'cancelada').reduce((n, b) => n + (b.seats ?? 1), 0);
        for (let i = 0; i < o.booked - mine; i++) {
          others.push({ id: `ocupada-${o.session_id}-${i}`, sessionId: o.session_id, clientId: '', status: 'reservada', createdAt: '' });
        }
      }
      return { bookings: [...own, ...others] };
    }
    case 'workout_logs': return { workoutLogs: (await fetchAll('workout_logs')).map(toLog) };
    case 'measurements': return { measurements: (await fetchAll('measurements')).map(toMeasurement) };
    case 'messages': {
      const [ms, reads] = await Promise.all([fetchAll('messages', '*', 'created_at'), fetchAll('message_reads')]);
      return {
        messages: ms.filter((m) => m.to_id).map((m): Message => ({
          id: m.id, fromId: m.from_id, toId: m.to_id, body: m.body, createdAt: iso(m.created_at),
          readBy: [m.from_id, ...reads.filter((r) => r.message_id === m.id).map((r) => r.user_id)],
        })),
      };
    }
    case 'payment_claims': {
      try {
        return { paymentClaims: (await fetchAll('payment_claims')).map((x): PaymentClaim => ({
          id: x.id, kind: x.kind ?? 'inscripcion', enrollmentId: opt(x.enrollment_id), userId: x.user_id, receipt: x.receipt ?? '',
          photo: x.photo ?? '', status: x.status, createdAt: iso(x.created_at),
        })) };
      } catch { return { paymentClaims: [] }; } // servidor sin la migración del aviso de pago
    }
    case 'exercise_videos': {
      try {
        return { exerciseVideos: (await fetchAll('exercise_videos')).map((x): ExerciseVideo => ({
          id: x.id, code: x.code, exerciseId: x.exercise_id, version: x.version, path: x.path, width: x.width, height: x.height,
          durationSec: Number(x.duration_sec), sizeBytes: Number(x.size_bytes), status: x.status, checklist: x.checklist ?? {}, validatedBy: x.validated_by,
          notes: x.notes, createdAt: iso(x.created_at), approvedAt: x.approved_at ? iso(x.approved_at) : undefined,
        })).sort((a, b) => b.version - a.version) };
      } catch { return { exerciseVideos: [] }; } // servidor sin la migración de los videos oficiales
    }
    case 'billing': {
      try {
        const b = (await fetchAll('billing_settings'))[0];
        return { monthlyFeeCRC: b?.monthly_fee_crc ?? null, instagram: b?.instagram ?? '' };
      }
      catch { return { monthlyFeeCRC: null }; } // servidor sin la migración de la mensualidad
    }
    case 'card_orders': {
      if (me?.role !== 'admin') return {};
      try {
        return { cardOrders: (await fetchAll('card_orders')).map(toCardOrder).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
      } catch { return { cardOrders: [] }; } // servidor sin la migración de Tilopay
    }
    case 'music': {
      const rows = await fetchAll('music_settings');
      return { music: rows[0] ? toMusic(rows[0]) : DEFAULT_MUSIC };
    }
    case 'preferences': {
      const rows = await fetchAll('preferences');
      return { preferences: Object.fromEntries(rows.map((r) => [r.user_id, r.data as Preferences])) };
    }
  }
}

/** Vuelve a leer del servidor las tablas indicadas (todas si no se indica ninguna). */
export async function refresh(tables: Table[] = ALL): Promise<void> {
  if (!me) return;
  const parts = await Promise.all([...new Set(tables)].map(load));
  if (!me) return; // cerró sesión mientras tanto
  replaceDb(Object.assign({}, ...parts));
}

// ----- tiempo real y actualización periódica -----
let channel: RealtimeChannel | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let appStateSub: { remove(): void } | null = null;
const pending = new Set<Table>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const TABLE_OF: Record<string, Table> = {
  profiles: 'profiles', enrollments: 'enrollments', payments: 'payments', sessions: 'sessions', bookings: 'bookings',
  messages: 'messages', routines: 'routines', routine_assignments: 'routines', posts: 'posts', prices: 'prices', music_settings: 'music', card_orders: 'card_orders', payment_claims: 'payment_claims', billing_settings: 'billing', exercise_videos: 'exercise_videos',
};

function schedule(t: Table) {
  pending.add(t);
  if (t === 'bookings') pending.add('sessions');
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const tables = [...pending];
    pending.clear();
    refresh(tables).catch(() => {});
  }, 400);
}

function startLive() {
  stopLive();
  channel = supabase().channel('farrach-cambios')
    .on('postgres_changes', { event: '*', schema: 'public' }, (p) => { const t = TABLE_OF[p.table]; if (t) schedule(t); })
    .subscribe();
  // Por si el tiempo real no llega (red móvil, ahorro de batería): al volver a la app y cada minuto.
  timer = setInterval(() => { if (AppState.currentState === 'active') refresh().catch(() => {}); }, 60_000);
  appStateSub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh().catch(() => {}); });
}
function stopLive() {
  if (channel) { supabase().removeChannel(channel); channel = null; }
  if (timer) { clearInterval(timer); timer = null; }
  appStateSub?.remove(); appStateSub = null;
}

let sessionEnded: (() => void) | null = null;
/** La AuthContext se entera si el servidor cierra la sesión (token vencido, cuenta eliminada…). */
export function onSessionEnded(cb: () => void): () => void {
  sessionEnded = cb;
  return () => { if (sessionEnded === cb) sessionEnded = null; };
}

// ======================= SESIÓN =======================
export async function init(): Promise<void> {
  initMemoryStore();
  resetCache();
  adminExists = (await rpc<boolean>('has_admin')) === true;
  supabase().auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' && me) { clearLocal(); sessionEnded?.(); }
  });
}

export const hasAdmin = () => adminExists;

/** Carga el perfil del usuario autenticado y todos sus datos. Cierra la sesión si no puede usar la app. */
async function enter(auth: AuthUser): Promise<User> {
  const rows = await call<Row[]>(supabase().from('profiles').select('*').eq('id', auth.id) as unknown as PromiseLike<{ data: Row[]; error: ServerError }>);
  const row = rows[0];
  if (!row) { await supabase().auth.signOut({ scope: 'local' }); fail('Esta cuenta ya no existe.'); }
  const u = toUser(row!);
  if (u.role === 'client' && u.status === 'suspended') {
    await supabase().auth.signOut({ scope: 'local' });
    fail('Tu cuenta está suspendida. Contacta a tu entrenador.');
  }
  me = u;
  replaceDb({ users: [u] });
  if (u.role === 'admin') { adminExists = true; await seedCatalogIfEmpty(); }
  // Respaldo del recordatorio diario (servidores antiguos no lo tienen).
  await rpc('check_due_reminders').catch(() => {});
  await refresh();
  startLive();
  return getDb().users.find((x) => x.id === u.id) ?? u;
}

function clearLocal() {
  stopLive();
  me = null;
  resetCache();
}

export async function restoreSession(): Promise<User | null> {
  const { data } = await supabase().auth.getSession();
  if (!data.session) return null;
  try { return await enter(data.session.user); } catch { clearLocal(); return null; }
}

export async function login(id: string, password: string): Promise<User> {
  let email = norm(id).replace(/^@/, '');
  if (email && !email.includes('@')) {
    // Con nombre de usuario: el servidor solo devuelve el correo si la contraseña es correcta.
    const found = await rpc<string | null>('username_email', { p_username: email, p_password: password });
    if (found === 'limit') fail('Demasiados intentos. Espera 15 minutos o entra con tu correo.');
    if (!found) fail('Usuario o contraseña incorrectos.');
    email = found!;
  }
  const res = await supabase().auth.signInWithPassword({ email, password });
  if (res.error) throw toAppError(res.error);
  return enter(res.data.user);
}

export async function logout(): Promise<void> {
  clearLocal();
  try { await supabase().auth.signOut({ scope: 'local' }); } catch { /* sin red: la sesión local ya se borró */ }
}

async function signUp(email: string, password: string, data: Record<string, string>): Promise<User> {
  const res = await supabase().auth.signUp({ email: norm(email), password, options: { data } });
  if (res.error) throw toAppError(res.error);
  if (!res.data.session) {
    // Con "Confirm email" activo en Supabase la cuenta queda creada pero hay que confirmar el correo.
    if (res.data.user && (res.data.user.identities?.length ?? 0) === 0) fail('Ya existe una cuenta con este correo.');
    fail('Cuenta creada. Confirma tu correo con el enlace que te enviamos y luego ingresa.');
  }
  return enter(res.data.user!);
}

/**
 * Registro propio. La cuenta queda PENDIENTE hasta que se paga la inscripción. Android: nombre completo, correo y contraseña.
 * Web: solo usuario y contraseña.
 */
export async function registerAccount(f: RegisterInput): Promise<User> {
  if (WEB) {
    const pw = Rules.passwordProblems(f.password);
    const user = await freeUsername(f.username);
    if (pw) fail(pw);
    if (!f.consent) fail('Acepta la política de privacidad para crear tu cuenta.');
    const x = f.extras;
    if (x && x.people.some((p) => !p.condition)) fail('Elige la condición física.');
    const second = x?.people[1];
    const partner = second ? await freeUsername(second.username) : '';
    if (partner && partner === user) fail('Cada persona necesita un nombre de usuario distinto.');
    return signUp(Rules.internalEmail(user), f.password, {
      self_signup: '1', full_name: Rules.internalName(user), consent: '1', username: user,
      ...(x ? { condition: x.people[0].condition, injuries: sanitize(x.people[0].injuries, 300) } : {}),
      ...(second ? { partner_username: partner, partner_condition: second.condition, partner_injuries: sanitize(second.injuries, 300) } : {}),
    });
  }
  const fullName = sanitize(f.fullName, 120).replace(/\s+/g, ' ');
  if (fullName.length < 3 || !fullName.includes(' ')) fail('Escribe tu nombre completo (nombre y apellido).');
  if (!Rules.isEmail(f.email)) fail('Correo no válido.');
  const pwErr = Rules.passwordProblems(f.password);
  if (pwErr) fail(pwErr);
  if (!f.consent) fail('Acepta la política de privacidad para crear tu cuenta.');
  const username = await freeUsername(f.username);
  return signUp(f.email, f.password, { self_signup: '1', full_name: fullName, consent: '1', username });
}

/** ¿El servidor ya guarda la segunda persona y la condición física? Si no, la web no las pide (se perderían). */
export async function signupExtras(): Promise<boolean> {
  try { return !!(await rpc<boolean>('signup_extras')); } catch { return false; }
}

/** Comprueba el formato y que nadie más use ese nombre de usuario. */
const WEB = Platform.OS === 'web';
async function freeUsername(raw: string): Promise<string> {
  const username = Rules.cleanUsername(raw);
  if (!Rules.isUsername(username, WEB)) fail(Rules.usernameHelp(WEB));
  // Servidor sin actualizar: la cuenta se crea igual y el usuario se elige después.
  const st = await rpc<string>('username_status', { p_username: username }).catch((e: Error) => { if (e.message === OUTDATED) return 'old'; throw e; });
  if (st === 'invalid') fail(Rules.usernameHelp(WEB));
  if (st === 'taken') fail(`El usuario «${username}» ya está ocupado. Prueba con otro.`);
  return username;
}

/** Elige el nombre de usuario (clientes anteriores y cuentas de Google o Apple). */
export async function completeAccount(f: { username: string; fullName: string; consent: boolean }): Promise<void> {
  const username = Rules.cleanUsername(f.username);
  if (!Rules.isUsername(username, WEB)) fail(Rules.usernameHelp(WEB));
  await rpc('complete_account', { p_username: username, p_full_name: sanitize(f.fullName, 120), p_consent: f.consent });
  await refresh(['profiles', 'enrollments']);
}

// ----- Google y Apple -----
let social: Promise<SocialProvider[]> | null = null;
/** Solo los que están activados en Supabase: así nunca se muestra un botón que no funciona. */
export function socialProviders(): Promise<SocialProvider[]> {
  social ??= fetch(AUTH_SETTINGS_URL, { headers: { apikey: PUBLIC_KEY } }).then((r) => r.json())
    .then((j) => (['google', 'apple'] as const).filter((p) => j?.external?.[p] === true)).catch(() => { social = null; return []; });
  return social;
}
export async function startSocial(provider: SocialProvider): Promise<void> {
  const redirectTo = Platform.OS === 'web' ? `${window.location.origin}${process.env.EXPO_BASE_URL ?? ''}/entrar` : Linking.createURL('/entrar');
  const res = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true, queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined } });
  if (res.error || !res.data.url) return fail('No se pudo abrir el inicio de sesión. Inténtalo de nuevo.');
  if (Platform.OS === 'web') window.location.assign(res.data.url);
  else await Linking.openURL(res.data.url);
}
/** Termina la entrada con Google o Apple al volver a la app. El código solo sirve en el dispositivo que lo pidió. */
export async function finishSocial(code: string): Promise<User> {
  const res = await supabase().auth.exchangeCodeForSession(code);
  if (res.error) return fail('El inicio de sesión venció o se abrió en otro navegador. Vuelve a intentarlo.');
  return enter(res.data.user);
}
/** Las cuentas creadas con Google o Apple no tienen contraseña. */
export const hasPassword = () => rpc<boolean>('has_password').then((v) => v !== false).catch(() => true);

// ======================= FISIOTERAPIA =======================
const toPhysioMsg = (r: Row): PhysioMessage => ({ id: r.id, sender: r.sender, body: r.body, createdAt: iso(r.created_at), read: !!r.read_at });
/** Últimos mensajes de fisioterapia sin su contenido, para avisar. Vacío si el servidor no está actualizado. */
export async function physioPings(): Promise<PhysioPing[]> {
  const { data } = await supabase().from('physio_messages').select('id, sender, client_id, created_at, read_at').order('created_at', { ascending: false }).limit(30);
  return (data ?? []).map((r) => ({ id: r.id, sender: r.sender, clientId: r.client_id, at: iso(r.created_at), read: !!r.read_at }));
}

/** Nombre del fisioterapeuta, o null si todavía no hay (o el servidor no está actualizado). */
export const physioName = () => rpc<string | null>('physio_name').catch(() => null);
export async function physioChat(clientId: string): Promise<PhysioMessage[]> {
  const rows = await call<Row[]>(supabase().from('physio_messages').select('*').eq('client_id', clientId).order('created_at', { ascending: false }).limit(300) as unknown as PromiseLike<{ data: Row[]; error: ServerError }>);
  return rows.map(toPhysioMsg).reverse();
}
export async function physioThreads(): Promise<PhysioThread[]> {
  return ((await rpc<Row[]>('physio_threads')) ?? []).map((r) => ({ clientId: r.client_id, name: Rules.shownName(r.name), lastBody: r.last_body, lastAt: iso(r.last_at), unread: r.unread }));
}
export async function physioSend(body: string, clientId?: string, consent = false): Promise<void> {
  await rpc('physio_send', { p_body: sanitize(body, 2000), p_client_id: clientId ?? null, p_consent: consent });
}
export async function physioMarkRead(clientId?: string): Promise<void> { await rpc('physio_mark_read', { p_client_id: clientId ?? null }); }
export async function physioDeleteChat(): Promise<void> { await rpc('physio_delete_chat'); }
export async function createPhysioInvite(actor: User, email: string): Promise<string> {
  if (actor.role !== 'admin') fail('Acceso restringido al administrador.');
  if (!Rules.isEmail(email)) fail('Correo no válido.');
  return rpc<string>('create_physio_invite', { p_email: norm(email) });
}
export async function removePhysio(actor: User): Promise<void> {
  if (actor.role !== 'admin') fail('Acceso restringido al administrador.');
  await rpc('remove_physio');
  await refresh(['profiles']);
}
/** El fisioterapeuta crea su cuenta con el código que le dio el entrenador. */
export async function registerPhysio(f: { fullName: string; email: string; code: string; password: string }): Promise<User> {
  if (sanitize(f.fullName).length < 3) fail('Escribe tu nombre completo.');
  if (!Rules.isEmail(f.email)) fail('Correo no válido.');
  const pwErr = Rules.passwordProblems(f.password);
  if (pwErr) fail(pwErr);
  if (!(await rpc<boolean>('check_physio_code', { p_email: norm(f.email), p_code: f.code }))) fail('Código no válido o vencido para este correo. Pide uno nuevo al entrenador.');
  return signUp(f.email, f.password, { physio_code: f.code, full_name: sanitize(f.fullName, 120) });
}

/** Podio del mes: los 3 primeros (nombre e inicial del apellido y lo logrado). Solo clientes activos y el admin. */
export async function monthlyPodium(month: string): Promise<PodiumRow[]> {
  const rows = await rpc<Row[]>('monthly_podium', { p_month: month });
  return (rows ?? []).map((r) => ({ place: r.place, name: Rules.shownName(r.name), points: r.points, attendances: r.attendances, workoutDays: r.workout_days, sets: r.sets }));
}

export async function setupAdmin(input: SetupInput): Promise<User> {
  if (adminExists) fail('Ya existe un administrador principal.');
  if (!sanitize(input.name)) fail('Indica tu nombre.');
  if (!Rules.isEmail(input.email)) fail('Correo no válido.');
  const pwErr = Rules.passwordProblems(input.password);
  if (pwErr) fail(pwErr);
  const code = sanitize(input.setupCode ?? '', 40);
  if (!code) fail('Escribe el código de instalación.');
  if (!(await rpc<boolean>('check_setup_code', { p_code: code }))) fail('Código de instalación incorrecto o ya usado.');
  return signUp(input.email, input.password, { setup_code: code, name: sanitize(input.name, 120), phone: sanitize(input.phone, 30) });
}

/** El cliente crea su contraseña con el código de activación que le dio el entrenador. */
export async function activateAccount(email: string, code: string, password: string): Promise<User> {
  if (!Rules.isEmail(email)) fail('Correo no válido.');
  const pwErr = Rules.passwordProblems(password);
  if (pwErr) fail(pwErr);
  const check = await rpc<string>('check_activation_code', { p_email: norm(email), p_code: code });
  if (check === 'exists') fail('Esta cuenta ya está activada. Ingresa con tu correo y contraseña.');
  if (check !== 'ok') fail('Código no válido o vencido para este correo. Pide uno nuevo a tu entrenador.');
  return signUp(email, password, { activation_code: code });
}

/** Restablece la contraseña con el código que generó el entrenador. */
export async function redeemResetCode(id: string, code: string, password: string): Promise<void> {
  const user = Rules.cleanUsername(id);
  const email = user && !user.includes('@') ? Rules.internalEmail(user) : id;
  if (!Rules.isEmail(email)) fail('Correo no válido.');
  const pwErr = Rules.passwordProblems(password);
  if (pwErr) fail(pwErr);
  const r = await rpc<string>('redeem_reset_code', { p_email: norm(email), p_code: code, p_password: password });
  if (r !== 'ok') fail(r);
}

export async function changePassword(actor: User, current: string, next: string): Promise<void> {
  const err = Rules.passwordProblems(next);
  if (err) fail(err);
  const check = await supabase().auth.signInWithPassword({ email: actor.email, password: current });
  if (check.error) fail('La contraseña actual no es correcta.');
  const res = await supabase().auth.updateUser({ password: next });
  if (res.error) throw toAppError(res.error);
}

/** Primera vez: sube la biblioteca técnica de ejercicios, cronómetros y rutinas plantilla. */
async function seedCatalogIfEmpty() {
  const { count } = await supabase().from('exercises').select('id', { count: 'exact', head: true });
  if ((count ?? 0) > 0) return;
  await call(supabase().from('exercises').upsert(EXERCISES.map(fromExercise)) as unknown as PromiseLike<{ data: unknown; error: ServerError }>);
  await call(supabase().from('timer_presets').upsert(TIMER_PRESETS.map(fromPreset)) as unknown as PromiseLike<{ data: unknown; error: ServerError }>);
  await call(supabase().from('routines').upsert(ROUTINE_TEMPLATES.map(fromRoutine)) as unknown as PromiseLike<{ data: unknown; error: ServerError }>);
}

// ======================= utilidades de escritura =======================
const q = <T = unknown>(p: unknown) => call<T>(p as PromiseLike<{ data: T; error: ServerError }>);
const db = () => supabase();
const requireAdmin = (actor: User) => { if (actor?.role !== 'admin') fail('Acceso restringido al administrador.'); };

// ======================= INSCRIPCIONES =======================
export async function submitEnrollment(f: EnrollmentForm): Promise<Enrollment> {
  if (sanitize(f.fullName).length < 3) fail('Indica tu nombre completo.');
  if (!Rules.isEmail(f.email)) fail('Correo electrónico no válido.');
  if (!Rules.isPhoneCR(f.phone)) fail('Teléfono no válido (8 dígitos, ej. 8888-8888).');
  if (!sanitize(f.goal)) fail('Cuéntanos tu objetivo deportivo.');
  if (sanitize(f.relevantInfo) && !f.consentGiven) fail('Para guardar tu información personal necesitamos tu consentimiento.');
  const id = await rpc<string>('submit_enrollment', { p: f });
  return {
    id, fullName: sanitize(f.fullName, 120), email: norm(f.email), phone: sanitize(f.phone, 30), goal: sanitize(f.goal, 500),
    experience: sanitize(f.experience, 500), modality: f.modality, relevantInfo: f.consentGiven ? sanitize(f.relevantInfo, 2000) : '',
    consentGiven: !!f.consentGiven, feeCRC: ENROLLMENT_FEE_CRC, status: 'solicitada', createdAt: now(), updatedAt: now(),
  };
}

export async function adminRegisterClient(actor: User, f: EnrollmentForm): Promise<Enrollment> {
  requireAdmin(actor);
  const e = await submitEnrollment(f);
  await rpc('set_enrollment_status', { p_id: e.id, p_to: 'pendiente_pago' });
  await refresh(['enrollments']);
  return getDb().enrollments.find((x) => x.id === e.id) ?? e;
}

export async function setEnrollmentStatus(actor: User, id: string, to: EnrollmentStatus): Promise<void> {
  requireAdmin(actor);
  if (to === 'confirmada') fail('Usa "Confirmar y activar cuenta".');
  await rpc('set_enrollment_status', { p_id: id, p_to: to });
  await refresh(['enrollments']);
}

/** Inscripción gratuita (cortesía): sin cobrar los ₡2.500. Solo el administrador; queda registrada. */
export async function grantFreeEnrollment(actor: User, id: string, reason: string): Promise<void> {
  requireAdmin(actor);
  await rpc('grant_free_enrollment', { p_id: id, p_reason: sanitize(reason, 200) });
  await refresh(['enrollments']);
}

export async function confirmEnrollment(actor: User, id: string): Promise<IssuedSecret & { code: string }> {
  requireAdmin(actor);
  const r = await rpc<{ activation_code: string; confirmation_code: string }>('confirm_enrollment', { p_id: id });
  await refresh(['enrollments']);
  return { secret: r.activation_code, secretKind: 'activation_code', code: r.confirmation_code };
}

export async function newActivationCode(actor: User, enrollmentId: string): Promise<IssuedSecret> {
  requireAdmin(actor);
  return { secret: await rpc<string>('new_activation_code', { p_enrollment_id: enrollmentId }), secretKind: 'activation_code' };
}

// ======================= CLIENTES =======================
export async function setClientStatus(actor: User, userId: string, status: AccountStatus): Promise<void> {
  requireAdmin(actor);
  await q(db().from('profiles').update({ status }).eq('id', userId).eq('role', 'client'));
  await refresh(['profiles']);
}

export async function adminDeleteClient(actor: User, clientId: string): Promise<void> {
  requireAdmin(actor);
  await removeReceipts(clientId).catch(() => {});
  await rpc('admin_delete_client', { p_client_id: clientId });
  await refresh();
}

export async function deleteMyAccount(actor: User, password: string): Promise<void> {
  if (actor.role === 'admin') {
    // Borra las fotos de los clientes mientras todavía es administrador, y solo si la contraseña es correcta.
    const { error } = await supabase().auth.signInWithPassword({ email: actor.email, password });
    if (error) fail('La contraseña no es correcta.');
    for (const u of getDb().users) if (u.role === 'client') await removeReceipts(u.id).catch(() => {});
  }
  await rpc('delete_my_account', { p_password: password });
  if (actor.role === 'client') await removeReceipts(actor.id).catch(() => {});
  if (actor.role === 'admin') adminExists = false;
  await logout();
}

export async function resetClientPassword(actor: User, userId: string): Promise<IssuedSecret> {
  requireAdmin(actor);
  return { secret: await rpc<string>('create_reset_code', { p_client_id: userId }), secretKind: 'reset_code' };
}

export async function updateClient(actor: User, userId: string, patch: Partial<Pick<User, 'name' | 'phone'>> & { profile?: Partial<NonNullable<User['profile']>> }) {
  requireAdmin(actor);
  const row: Row = {};
  if (patch.name != null) row.name = sanitize(patch.name, 120);
  if (patch.phone != null) row.phone = sanitize(patch.phone, 30);
  const p = patch.profile;
  if (p?.goal != null) row.goal = sanitize(p.goal, 500);
  if (p?.experience != null) row.experience = sanitize(p.experience, 500);
  if (p?.modality != null) row.modality = p.modality;
  if (p?.relevantInfo != null) row.relevant_info = sanitize(p.relevantInfo, 2000);
  if (p?.consentGiven != null) row.consent_given = p.consentGiven;
  await q(db().from('profiles').update(row).eq('id', userId).eq('role', 'client'));
  await refresh(['profiles']);
}

// ======================= PAGOS =======================
export async function recordPayment(actor: User, p: PaymentInput): Promise<Payment> {
  requireAdmin(actor);
  if (!Number.isInteger(p.amountCRC) || p.amountCRC <= 0) fail('Importe no válido.');
  if (isNaN(new Date(p.paidAt).getTime())) fail('Fecha de pago no válida.');
  const id = await rpc<string>('record_payment', { p: { ...p, paidAt: new Date(p.paidAt).toISOString() } });
  await refresh(['payments']);
  return getDb().payments.find((x) => x.id === id)!;
}
export async function confirmPayment(actor: User, paymentId: string): Promise<void> {
  requireAdmin(actor);
  await rpc('confirm_payment', { p_id: paymentId });
  await refresh(['payments', 'enrollments', 'profiles']); // la cuenta del cliente puede activarse al confirmar
}
export async function voidPayment(actor: User, paymentId: string): Promise<void> {
  requireAdmin(actor);
  await rpc('void_payment', { p_id: paymentId });
  await refresh(['payments']);
}

// ======================= PRECIOS =======================
export async function upsertPrice(actor: User, p: Omit<PriceItem, 'id'> & { id?: string }) {
  requireAdmin(actor);
  if (!sanitize(p.name)) fail('Nombre requerido.');
  if (!Number.isInteger(p.amountCRC) || p.amountCRC < 0) fail('Importe no válido.');
  await q(db().from('prices').upsert({ id: p.id ?? newId(), name: sanitize(p.name, 120), description: sanitize(p.description, 500), amount_crc: p.amountCRC, active: p.active }));
  await refresh(['prices']);
}
export async function deletePrice(actor: User, id: string) {
  requireAdmin(actor);
  await q(db().from('prices').delete().eq('id', id));
  await refresh(['prices']);
}

// ======================= PAGO CON TARJETA =======================
function checkedPaymentInfo(p: PaymentInfo): PaymentInfo {
  try { return Rules.normalizePaymentInfo(p); } catch (e) { return fail((e as Error).message); }
}
// Se lee bajo demanda: la app de clientes la necesita incluso sin sesión (tras enviar la inscripción).
export async function getPaymentInfo(): Promise<PaymentInfo> {
  const rows = await q<Row[]>(db().from('payment_info').select('card_payment_url').limit(1));
  return { cardPaymentUrl: rows?.[0]?.card_payment_url ?? '' };
}
export async function setPaymentInfo(actor: User, p: PaymentInfo): Promise<void> {
  requireAdmin(actor);
  const info = checkedPaymentInfo(p);
  await q(db().from('payment_info').update({ card_payment_url: info.cardPaymentUrl, updated_at: now() }).eq('id', true));
}

// ======================= AVISO DE PAGO (ASISTENTE) =======================
/** El cliente avisa que ya pagó. Solo crea un aviso para el entrenador: no marca nada como pagado. */
export async function reportPayment(p: { receipt?: string; photo?: string; kind: ClaimKind }): Promise<'avisado' | 'ya_confirmado'> {
  const r = await rpc<string>('report_payment', { p_receipt: sanitize(p.receipt ?? '', 40), p_photo: p.photo ?? '', p_kind: p.kind });
  refresh(['payment_claims']).catch(() => {});
  return r === 'ya_confirmado' ? 'ya_confirmado' : 'avisado';
}

// ======================= MENSUALIDAD Y FOTO DEL SINPE =======================
const RECEIPTS = 'comprobantes';
/** Sube la foto a la carpeta privada del cliente. Devuelve su ruta. No paga nada: el entrenador la revisa. */
export async function uploadReceipt(actor: User, pick: PhotoPick): Promise<string> {
  const { ext, type } = checkPhotoPick(pick);
  const path = `${actor.id}/sinpe-${Date.now()}.${ext}`;
  const body = pick.file ?? await (await fetch(pick.uri)).arrayBuffer();
  await call(supabase().storage.from(RECEIPTS).upload(path, body, { contentType: type, upsert: false }) as unknown as PromiseLike<{ data: unknown; error: ServerError }>);
  return path;
}
/** Enlace temporal (10 minutos) para ver una foto privada. */
export async function receiptUrl(path: string): Promise<string> {
  const d = await call<{ signedUrl: string }>(supabase().storage.from(RECEIPTS).createSignedUrl(path, 600) as unknown as PromiseLike<{ data: { signedUrl: string }; error: ServerError }>);
  return d.signedUrl;
}
/** Borra las fotos de una cuenta que se va a eliminar. */
async function removeReceipts(userId: string): Promise<void> {
  const box = supabase().storage.from(RECEIPTS);
  const { data } = await box.list(userId, { limit: 1000 });
  if (data?.length) await box.remove(data.map((f) => `${userId}/${f.name}`));
}
export async function setMonthlyFee(actor: User, amountCRC: number): Promise<void> {
  requireAdmin(actor);
  if (!Number.isInteger(amountCRC) || amountCRC <= 0) fail('Importe no válido.');
  const rows = await q<Row[]>(db().from('billing_settings').update({ monthly_fee_crc: amountCRC, updated_at: now() }).eq('id', true).select());
  if (!rows?.length) fail('No se pudo guardar el precio.');
  await refresh(['billing']);
}
/** Usuario de Instagram del negocio. Vacío = no se muestra. */
export async function setInstagram(actor: User, username: string): Promise<void> {
  requireAdmin(actor);
  const user = username.trim() ? parseInstagram(username) : '';
  if (user == null) return fail('Usuario de Instagram no válido. Ejemplo: @farrachperformance');
  const rows = await q<Row[]>(db().from('billing_settings').update({ instagram: user, updated_at: now() }).eq('id', true).select());
  if (!rows?.length) fail('No se pudo guardar el usuario.');
  await refresh(['billing']);
}
/** Suma un mes al cliente. Con importe = pago recibido; sin importe = mes de cortesía. */
export async function confirmMonth(actor: User, clientId: string, pay: { amountCRC: number; method: PaymentMethod; reference: string } | null): Promise<string> {
  requireAdmin(actor);
  const until = await rpc<string>('confirm_month', { p_client_id: clientId, p_amount: pay?.amountCRC ?? null, p_method: pay?.method ?? 'otro', p_reference: pay?.reference ?? '' });
  await refresh(['profiles', 'payments', 'payment_claims']);
  return iso(until);
}
export async function rejectClaim(actor: User, claimId: string): Promise<void> {
  requireAdmin(actor);
  await q(db().from('payment_claims').update({ status: 'rechazado' }).eq('id', claimId));
  await refresh(['payment_claims']);
}

// ======================= PAGO CON TARJETA (TILOPAY) =======================
async function cardFn(path: string, init?: RequestInit, base = CARD_FUNCTION_URL) {
  let r: Response;
  try {
    r = await fetch(`${base}/${path}`, { ...init, headers: { 'Content-Type': 'application/json', apikey: PUBLIC_KEY, ...(init?.headers ?? {}) } });
  } catch { return fail('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) fail(typeof j?.error === 'string' ? j.error : 'El pago con tarjeta no está disponible en este momento.');
  return j;
}
/** ¿Está activado el pago con tarjeta por Tilopay en el servidor? */
export async function cardGatewayEnabled(): Promise<boolean> {
  try { return (await cardFn('status')).enabled === true; } catch { return false; }
}
/** Abre una orden de pago y devuelve la página segura de Tilopay. El pago lo confirma el servidor con Tilopay. */
export async function startCardPayment(enrollmentId: string): Promise<string> {
  const j = await cardFn('start', { method: 'POST', body: JSON.stringify({ enrollmentId }) });
  if (!/^https:\/\//.test(String(j.url ?? ''))) fail('No se pudo abrir la página de pago.');
  return String(j.url);
}

/** PayPal: ¿activado en el servidor? Devuelve el monto en USD o null. */
export async function paypalStatus(): Promise<{ amount: string; currency: string } | null> {
  try {
    const j = await cardFn('status', undefined, PAYPAL_FUNCTION_URL);
    return j.enabled === true ? { amount: String(j.amount), currency: String(j.currency) } : null;
  } catch { return null; }
}
/** Crea la orden en PayPal y devuelve el enlace para pagar. El cobro lo confirma el servidor con PayPal. */
export async function startPaypalPayment(enrollmentId: string): Promise<string> {
  const j = await cardFn('start', { method: 'POST', body: JSON.stringify({ enrollmentId }) }, PAYPAL_FUNCTION_URL);
  if (!/^https:\/\//.test(String(j.url ?? ''))) fail('No se pudo abrir PayPal.');
  return String(j.url);
}

// ======================= RANKING =======================
/** El cliente solo recibe SU lugar y sus puntos; el servidor calcula el resto sin mostrarlo. */
export async function myMonthlyRank(actor: User, month: string): Promise<MyRank | null> {
  if (actor.role === 'admin') return null;
  const rows = await rpc<Row[]>('my_monthly_rank', { p_month: month });
  const r = rows?.[0];
  return r ? { place: r.place, points: r.points, participants: r.participants, attendances: r.attendances, workoutDays: r.workout_days, sets: r.sets, measurementDays: r.measurement_days } : null;
}

// ======================= MÚSICA =======================
export async function getMusicSettings(): Promise<MusicSettings> {
  return getDb().music ?? DEFAULT_MUSIC;
}
export async function setMusicSettings(actor: User, m: MusicSettings): Promise<void> {
  requireAdmin(actor);
  let clean: MusicSettings;
  try { clean = Rules.normalizeMusicSettings(m, { allowFile: false }); } catch (e) { return fail((e as Error).message); }
  const row: Row = { enabled: clean.enabled, updated_at: now() };
  for (const [a, col] of Object.entries(MUSIC_COL) as [Ambience, string][]) {
    row[`${col}_title`] = clean.tracks[a].title;
    row[`${col}_source`] = clean.tracks[a].source;
  }
  await q(db().from('music_settings').update(row).eq('id', true));
  await refresh(['music']);
}
/** Sube el audio al almacenamiento del servidor (carpeta pública «music», solo el administrador escribe). */
export async function uploadMusicFile(actor: User, ambience: Ambience, pick: AudioPick): Promise<string> {
  requireAdmin(actor);
  const ext = checkAudioPick(pick);
  const path = `${ambience}-${Date.now()}.${ext}`;
  const body = pick.file ?? await (await fetch(pick.uri)).arrayBuffer();
  const type = pick.mimeType || (ext === 'mp3' ? 'audio/mpeg' : ext === 'wav' ? 'audio/wav' : ext === 'ogg' ? 'audio/ogg' : 'audio/mp4');
  await call(supabase().storage.from('music').upload(path, body, { contentType: type, upsert: false }) as unknown as PromiseLike<{ data: unknown; error: ServerError }>);
  return `storage:music/${path}`;
}
export function resolveMusicSource(source: string): string | null {
  if (/^https:\/\//.test(source)) return source;
  const m = /^storage:music\/(.+)$/.exec(source);
  return m ? supabase().storage.from('music').getPublicUrl(m[1]).data.publicUrl : null;
}

// ======================= CONTENIDO DE ENTRENAMIENTO =======================
export async function upsertExercise(actor: User, e: Exercise) {
  requireAdmin(actor);
  if (!sanitize(e.name)) fail('Nombre requerido.');
  await q(db().from('exercises').upsert(fromExercise(e)));
  await refresh(['exercises']);
}
/** Añade los ejercicios del catálogo de la app que faltan en la biblioteca (no cambia los existentes). */
export async function addCatalogExercises(actor: User): Promise<number> {
  requireAdmin(actor);
  const have = new Set(getDb().exercises.map((e) => e.id));
  const missing = EXERCISES.filter((e) => !have.has(e.id));
  if (!missing.length) return 0;
  await q(db().from('exercises').upsert(missing.map(fromExercise), { onConflict: 'id', ignoreDuplicates: true }));
  await refresh(['exercises']);
  return missing.length;
}
export async function deleteExercise(actor: User, id: string) {
  requireAdmin(actor);
  if (getDb().routines.some((r) => r.items.some((i) => i.exerciseId === id))) fail('El ejercicio está en uso en alguna rutina.');
  const files = (getDb().exerciseVideos ?? []).filter((v) => v.exerciseId === id).map((v) => v.path);
  await q(db().from('exercises').delete().eq('id', id));
  if (files.length) await supabase().storage.from(TECHNIQUE).remove(files);
  await refresh(['exercises', 'exercise_videos']);
}

// ======================= VIDEOS OFICIALES DE TÉCNICA =======================
const TECHNIQUE = 'tecnica';
/** Sube una versión nueva. Queda en revisión: nadie más la ve hasta que se aprueba y se publica. */
export async function uploadExerciseVideo(actor: User, exerciseId: string, pick: VideoPick): Promise<void> {
  requireAdmin(actor);
  const { errors } = checkVideo({ ...pick, sizeBytes: pick.size });
  if (errors.length) fail(errors.join(' '));
  const path = `${exerciseId}/${Date.now()}.mp4`;
  const box = supabase().storage.from(TECHNIQUE);
  const body = pick.file ?? await (await fetch(pick.uri)).arrayBuffer();
  await call(box.upload(path, body, { contentType: 'video/mp4', upsert: false, cacheControl: '31536000' }) as unknown as PromiseLike<{ data: unknown; error: ServerError }>);
  try {
    await rpc('register_exercise_video', { p_exercise_id: exerciseId, p_path: path, p_width: Math.round(pick.width), p_height: Math.round(pick.height), p_duration: Math.round(pick.durationSec * 10) / 10 });
  } catch (e) { await box.remove([path]); throw e; }
  await refresh(['exercise_videos']);
}
export async function approveExerciseVideo(actor: User, id: string, checklist: VideoChecklist, validatedBy: string, notes: string): Promise<void> {
  requireAdmin(actor);
  await rpc('approve_exercise_video', { p_id: id, p_checklist: checklist, p_validated_by: sanitize(validatedBy, 80), p_notes: sanitize(notes, 500) });
  await refresh(['exercise_videos']);
}
export async function setExerciseVideoLive(actor: User, id: string, live: boolean): Promise<void> {
  requireAdmin(actor);
  await rpc('set_exercise_video_live', { p_id: id, p_live: live });
  await refresh(['exercise_videos']);
}
export async function deleteExerciseVideo(actor: User, id: string): Promise<void> {
  requireAdmin(actor);
  const path = await rpc<string>('delete_exercise_video', { p_id: id });
  await supabase().storage.from(TECHNIQUE).remove([path]);
  await refresh(['exercise_videos']);
}
/** Enlace temporal (3 horas). La APK y la web piden el mismo archivo. */
export async function exerciseVideoUrl(path: string): Promise<string> {
  const d = await call<{ signedUrl: string }>(supabase().storage.from(TECHNIQUE).createSignedUrl(path, 10800) as unknown as PromiseLike<{ data: { signedUrl: string }; error: ServerError }>);
  return d.signedUrl;
}
export async function upsertRoutine(actor: User, r: Routine) {
  requireAdmin(actor);
  if (!sanitize(r.name)) fail('La rutina necesita un nombre.');
  await q(db().from('routines').upsert(fromRoutine(r)));
  const keep = [...new Set(r.clientIds)];
  let del = db().from('routine_assignments').delete().eq('routine_id', r.id);
  if (keep.length) del = del.not('client_id', 'in', `(${keep.join(',')})`);
  await q(del);
  if (keep.length) await q(db().from('routine_assignments').upsert(keep.map((c) => ({ routine_id: r.id, client_id: c })), { ignoreDuplicates: true }));
  await refresh(['routines']);
}
export async function deleteRoutine(actor: User, id: string) {
  requireAdmin(actor);
  await q(db().from('routines').delete().eq('id', id));
  await refresh(['routines']);
}
export async function upsertTimerPreset(actor: User, t: TimerPreset) {
  requireAdmin(actor);
  await q(db().from('timer_presets').upsert(fromPreset(t)));
  await refresh(['timer_presets']);
}
export async function deleteTimerPreset(actor: User, id: string) {
  requireAdmin(actor);
  await q(db().from('timer_presets').delete().eq('id', id));
  await refresh(['timer_presets', 'routines']);
}
export async function upsertPost(actor: User, p: ContentPost) {
  requireAdmin(actor);
  await q(db().from('posts').upsert({ id: p.id, title: sanitize(p.title, 200), body: sanitize(p.body, 5000), area: p.area, published: p.published, created_at: p.createdAt || now() }));
  await refresh(['posts']);
}
export async function deletePost(actor: User, id: string) {
  requireAdmin(actor);
  await q(db().from('posts').delete().eq('id', id));
  await refresh(['posts']);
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
  await q(db().from('sessions').upsert({
    id: s.id, title: sanitize(s.title, 120) || 'Sesión', modality: s.modality, area: s.area, starts_at: new Date(s.startsAt).toISOString(),
    duration_min: s.durationMin, capacity, location: sanitize(s.location, 200), notes: sanitize(s.notes, 1000),
    client_id: s.modality === 'personal' ? s.clientId ?? null : null, cancelled: !!s.cancelled,
  }));
  if (!existing && s.modality === 'personal' && s.clientId) await rpc('admin_book', { p_session_id: s.id, p_client_id: s.clientId });
  await refresh(['sessions', 'bookings']);
}
export async function cancelSession(actor: User, id: string) {
  requireAdmin(actor);
  await rpc('cancel_session', { p_id: id });
  await refresh(['sessions', 'bookings']);
}
export async function bookSession(actor: User, sessionId: string): Promise<Booking> {
  const s = getDb().sessions.find((x) => x.id === sessionId) ?? fail('Sesión no encontrada.');
  const check = Rules.canBook(s!, actor, getDb().bookings, Date.now());
  if (!check.ok) fail(check.reason);
  const id = await rpc<string>('book_session', { p_session_id: sessionId });
  await refresh(['bookings', 'sessions']);
  return getDb().bookings.find((b) => b.id === id) ?? { id, sessionId, clientId: actor.id, status: 'reservada', createdAt: now() };
}
export async function adminBook(actor: User, sessionId: string, clientId: string): Promise<Booking> {
  requireAdmin(actor);
  const id = await rpc<string>('admin_book', { p_session_id: sessionId, p_client_id: clientId });
  await refresh(['bookings']);
  return getDb().bookings.find((b) => b.id === id) ?? { id, sessionId, clientId, status: 'reservada', createdAt: now() };
}
export async function cancelBooking(actor: User, bookingId: string) {
  await rpc('cancel_booking', { p_booking_id: bookingId });
  await refresh(['bookings']);
}
export async function setAttendance(actor: User, bookingId: string, status: Extract<BookingStatus, 'asistio' | 'no_asistio' | 'reservada'>) {
  requireAdmin(actor);
  await q(db().from('bookings').update({ status }).eq('id', bookingId));
  await refresh(['bookings']);
}

// ======================= PROGRESO =======================
export async function saveWorkoutLog(actor: User, log: Omit<WorkoutLog, 'id' | 'clientId'> & { id?: string }) {
  if (actor.role !== 'client') fail('Sesión no válida.');
  const item: WorkoutLog = { ...log, id: log.id ?? newId(), clientId: actor.id, notes: sanitize(log.notes, 1000) };
  await q(db().from('workout_logs').upsert({
    id: item.id, client_id: actor.id, routine_id: item.routineId ?? null, title: sanitize(item.title, 200), date: new Date(item.date).toISOString(),
    entries: item.entries, completed: item.completed, duration_sec: item.durationSec ?? null, rpe: item.rpe ?? null, notes: item.notes,
  }));
  await refresh(['workout_logs']);
  return item;
}
export async function addMeasurement(actor: User, m: Omit<Measurement, 'id' | 'clientId'>, clientId?: string) {
  const target = actor.role === 'admin' ? clientId ?? fail('Cliente requerido.') : actor.id;
  await q(db().from('measurements').insert({
    id: newId(), client_id: target, date: new Date(m.date).toISOString(), weight_kg: m.weightKg ?? null, body_fat_pct: m.bodyFatPct ?? null,
    waist_cm: m.waistCm ?? null, chest_cm: m.chestCm ?? null, arm_cm: m.armCm ?? null, thigh_cm: m.thighCm ?? null, notes: sanitize(m.notes, 500),
  }));
  await refresh(['measurements']);
}

// ======================= MENSAJES =======================
export async function sendMessage(actor: User, toId: string, body: string) {
  const text = sanitize(body, 2000);
  if (!text) fail('Escribe un mensaje.');
  if (actor.role === 'client') {
    const admin = getDb().users.find((x) => x.role === 'admin');
    if (!admin || toId !== admin.id) fail('Solo puedes escribir a tu entrenador.');
  }
  await q(db().from('messages').insert({ id: newId(), from_id: actor.id, to_id: toId, body: text }));
  await refresh(['messages']);
}
export async function markRead(actor: User, ids: string[]) {
  const unread = getDb().messages.filter((m) => ids.includes(m.id) && !m.readBy.includes(actor.id));
  if (!unread.length) return;
  // Se marca en la caché al momento (evita repetir la llamada) y luego en el servidor.
  const set = new Set(unread.map((m) => m.id));
  mutate((d) => { d.messages = d.messages.map((m) => (set.has(m.id) ? { ...m, readBy: [...m.readBy, actor.id] } : m)); });
  await q(db().from('message_reads').upsert(unread.map((m) => ({ message_id: m.id, user_id: actor.id })), { ignoreDuplicates: true }));
}

// ======================= PREFERENCIAS =======================
export async function setPreferences(actor: User, patch: Partial<Preferences>) {
  const next = { ...getPreferences(actor.id), ...patch };
  mutate((d) => { d.preferences[actor.id] = next; }); // el volumen responde al instante
  await q(db().from('preferences').upsert({ user_id: actor.id, data: next }));
}
