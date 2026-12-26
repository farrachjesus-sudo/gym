import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { BACKEND_ENABLED, supabase } from '../data/backend';
import { buildNotices, newSince, type Notice } from '../domain/notices';

const TASK = 'farrach-avisos-entrenador';
const MARK = 'farrach.notices.notified';
const CHANNEL = 'suscripciones';
const iso = (v: string) => new Date(v).toISOString();

let chain: Promise<unknown> = Promise.resolve();
/** Muestra una notificación por cada aviso nuevo. El identificador es el del aviso: nunca sale repetida. */
export function notifyNew(notices: Notice[]): Promise<void> {
  const run = chain.then(async () => {
    const r = newSince(notices, await AsyncStorage.getItem(MARK));
    await AsyncStorage.setItem(MARK, r.mark);
    for (const n of r.fresh.slice(0, 5).reverse()) {
      await Notifications.scheduleNotificationAsync({
        identifier: n.id, content: { title: n.title, body: n.body, sound: true, data: { href: n.href } }, trigger: { channelId: CHANNEL },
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
export async function disableCoachNotices(): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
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
export function onNoticeTap(open: (href: string) => void): () => void {
  const go = (r: Notifications.NotificationResponse | null) => {
    const href = r?.notification.request.content.data?.href;
    if (typeof href === 'string' && href.startsWith('/admin/')) { open(href); Notifications.clearLastNotificationResponse(); }
  };
  go(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}
