import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { BACKEND_ENABLED, supabase } from '../data/backend';
import { buildClientNotices, buildPhysioNotices } from '../domain/clientNotices';
import { buildNotices, newSince } from '../domain/notices';

const TASK = 'farrach-avisos-entrenador';
const MARK = 'farrach.notices.notified';
const CHANNEL = 'suscripciones';
const CLIENT_CHANNEL = 'mensajes';
const REMIND_CHANNEL = 'racha-y-sesiones';
type Notice = { id: string; at: string; title: string; body: string; href: string; seen?: boolean };
/** Marca separada por cuenta: dos personas pueden usar el mismo teléfono. */
const clientMark = (userId: string) => `${MARK}.${userId}`;
const iso = (v: string) => new Date(v).toISOString();

let chain: Promise<unknown> = Promise.resolve();
/** Muestra una notificación por cada aviso nuevo. El identificador es el del aviso: nunca sale repetida. */
export function notifyNew(notices: Notice[], clientId?: string): Promise<void> {
  const key = clientId ? clientMark(clientId) : MARK;
  const run = chain.then(async () => {
    const r = newSince(notices, await AsyncStorage.getItem(key));
    await AsyncStorage.setItem(key, r.mark);
    for (const n of r.fresh.filter((n) => !n.seen).slice(0, 5).reverse()) {
      await Notifications.scheduleNotificationAsync({
        identifier: n.id, content: { title: n.title, body: n.body, sound: true, data: { href: n.href } }, trigger: { channelId: clientId ? CLIENT_CHANNEL : CHANNEL },
      });
    }
  });
  chain = run.catch(() => {});
  return run;
}

/** Con la app cerrada: Android despierta esta tarea cada cierto tiempo y revisa si hay suscripciones o pagos nuevos. */
async function checkServer(): Promise<void> {
  if (!BACKEND_ENABLED) return;
  const db = supabase();
  const { data } = await db.auth.getSession();
  if (!data.session) return;
  const since = new Date(Date.now() - 7 * 86400e3).toISOString();
  const uid = data.session.user.id;
  const me = await db.from('profiles').select('role').eq('id', uid).maybeSingle();
  if (me.error) throw new Error(me.error.message);
  if (me.data?.role === 'client' || me.data?.role === 'physio') return checkClient(uid, me.data.role, since);
  const [users, enr, claims, pays] = await Promise.all([
    db.from('profiles').select('id, name, role'),
    db.from('enrollments').select('id, full_name, created_at, fee_crc').gte('created_at', since),
    db.from('payment_claims').select('*').gte('created_at', since),
    db.from('payments').select('id, payer_name, concept, amount_crc, provider, status, confirmed_at').gte('confirmed_at', since),
  ]);
  const failed = users.error ?? enr.error ?? claims.error ?? pays.error;
  if (failed) throw new Error(failed.message);
  if (!users.data!.some((u) => u.id === data.session!.user.id && u.role === 'admin')) return;
  await notifyNew(buildNotices({
    users: users.data!,
    enrollments: enr.data!.map((e) => ({ id: e.id, fullName: e.full_name, createdAt: iso(e.created_at), feeCRC: e.fee_crc })),
    claims: claims.data!.map((c) => ({ id: c.id, userId: c.user_id, kind: c.kind ?? 'inscripcion', photo: c.photo ?? '', createdAt: iso(c.created_at) })),
    payments: pays.data!.map((p) => ({ id: p.id, payerName: p.payer_name, concept: p.concept, amountCRC: p.amount_crc, provider: p.provider, status: p.status, confirmedAt: iso(p.confirmed_at) })),
  }));
}

async function checkClient(uid: string, role: 'client' | 'physio', since: string): Promise<void> {
  const db = supabase();
  const ph = await db.from('physio_messages').select('id, sender, client_id, created_at, read_at').gte('created_at', since);
  const physio = (ph.data ?? []).map((r) => ({ id: r.id, sender: r.sender, clientId: r.client_id, at: iso(r.created_at), read: !!r.read_at }));
  if (role === 'physio') return notifyNew(buildPhysioNotices(physio), uid);
  const [msgs, reads, routines, pays, posts] = await Promise.all([
    db.from('messages').select('id, from_id, to_id, body, created_at').eq('to_id', uid).gte('created_at', since),
    db.from('message_reads').select('message_id').eq('user_id', uid),
    db.from('routines').select('id, name, updated_at').gte('updated_at', since),
    db.from('payments').select('id, client_id, amount_crc, status, confirmed_at').eq('client_id', uid).gte('confirmed_at', since),
    db.from('posts').select('id, title, published, created_at').gte('created_at', since),
  ]);
  const failed = msgs.error ?? reads.error ?? routines.error ?? pays.error ?? posts.error;
  if (failed) throw new Error(failed.message);
  const read = new Set(reads.data!.map((r) => r.message_id));
  await notifyNew(buildClientNotices({
    userId: uid, physio,
    messages: msgs.data!.map((m) => ({ id: m.id, fromId: m.from_id, toId: m.to_id, body: m.body, createdAt: iso(m.created_at), readBy: read.has(m.id) ? [uid] : [] })),
    routines: routines.data!.map((r) => ({ id: r.id, name: r.name, updatedAt: iso(r.updated_at) })),
    payments: pays.data!.map((p) => ({ id: p.id, clientId: p.client_id, amountCRC: p.amount_crc, status: p.status, confirmedAt: iso(p.confirmed_at) })),
    posts: posts.data!.map((p) => ({ id: p.id, title: p.title, published: p.published, createdAt: iso(p.created_at) })),
  }), uid);
}

TaskManager.defineTask(TASK, async () => {
  try { await checkServer(); return BackgroundTask.BackgroundTaskResult.Success; }
  catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});

/** Pide permiso y activa la revisión con la app cerrada. Devuelve false si el teléfono no permite notificaciones. */
export async function enableCoachNotices(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Suscripciones y pagos', importance: AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250], lightColor: '#C9A66B' });
  }
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }).catch(() => {});
  const perm = await Notifications.getPermissionsAsync();
  return perm.granted || (await Notifications.requestPermissionsAsync()).granted;
}
/** Lo mismo para clientes y fisioterapeuta, con sus propios canales: cada uno se puede apagar en los ajustes del teléfono. */
export async function enableClientNotices(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CLIENT_CHANNEL, { name: 'Mensajes, rutinas y pagos', importance: AndroidImportance.HIGH, lightColor: '#C9A66B' });
    await Notifications.setNotificationChannelAsync(REMIND_CHANNEL, { name: 'Racha y sesiones', importance: AndroidImportance.HIGH, lightColor: '#C9A66B' });
  }
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }).catch(() => {});
  const perm = await Notifications.getPermissionsAsync();
  return perm.granted || (await Notifications.requestPermissionsAsync()).granted;
}

export interface Reminder { id: string; at: Date; title: string; body: string; href: string }
const PREFIX = 'rec-';
/** Deja programados exactamente estos recordatorios (racha y sesiones) y quita los que ya no aplican. */
export function syncReminders(list: Reminder[]): Promise<void> {
  const run = chain.then(async () => {
    const old = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(PREFIX));
    await Promise.all(old.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    if (!list.length || !(await Notifications.getPermissionsAsync()).granted) return;
    for (const r of list.filter((x) => x.at.getTime() > Date.now())) {
      await Notifications.scheduleNotificationAsync({
        identifier: PREFIX + r.id, content: { title: r.title, body: r.body, sound: true, data: { href: r.href } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: REMIND_CHANNEL },
      });
    }
  });
  chain = run.catch(() => {});
  return run;
}

export async function disableCoachNotices(): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
}

export async function testClientNotice(): Promise<boolean> {
  if (!(await enableClientNotices())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: '🔥 Así te avisaré (prueba)', body: 'De tu racha, tus sesiones, tus mensajes y tus pagos.', sound: true, data: { href: '/notificaciones' } }, trigger: { channelId: REMIND_CHANNEL },
  });
  return true;
}

/** Notificación de prueba para comprobar que el teléfono las muestra. */
export async function testNotice(): Promise<boolean> {
  if (!(await enableCoachNotices())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: '🥊 Nueva suscripción (prueba)', body: 'Así te avisaré cuando alguien se suscriba.', sound: true, data: { href: '/admin/notificaciones' } }, trigger: { channelId: CHANNEL },
  });
  return true;
}

/** Al tocar la notificación se abre la pantalla correspondiente. */
const CLIENT_ROUTES = /^\/(entrenador|fisioterapia|mensualidad|progreso|calendario|notificaciones|inicio|rutina\/[\w-]+|fisio\/[\w-]+)$/;
export function onNoticeTap(open: (href: string) => void, client = false): () => void {
  const go = (r: Notifications.NotificationResponse | null) => {
    const href = r?.notification.request.content.data?.href;
    if (typeof href === 'string' && (client ? CLIENT_ROUTES.test(href) : href.startsWith('/admin/'))) { open(href); Notifications.clearLastNotificationResponse(); }
  };
  go(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}
