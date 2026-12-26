import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { REMINDER_DAYS } from '../domain/rules';

const ID = 'mensualidad-por-vencer';
const CHANNEL = 'recordatorios';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Programa el aviso en el teléfono 2 días antes del vencimiento, a las 9:00 a. m. Sin fecha: lo cancela. */
export async function scheduleDueReminder(paidUntil: string | undefined, body: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(ID).catch(() => {});
  if (!paidUntil) return;
  const at = new Date(paidUntil);
  at.setDate(at.getDate() - REMINDER_DAYS);
  at.setHours(9, 0, 0, 0);
  if (at.getTime() <= Date.now()) return; // ya pasó: el mensaje dentro de la app lo cubre
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Recordatorios de pago', importance: AndroidImportance.HIGH });
  }
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && !(await Notifications.requestPermissionsAsync()).granted) return;
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: { title: 'FARRACH PERFORMANCE', body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
  });
}
