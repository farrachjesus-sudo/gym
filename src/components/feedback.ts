import { Alert, Platform } from 'react-native';
import { errorMessage } from '../data/api';

/** Aviso simple, compatible con Android y web. */
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') (globalThis as any).alert?.([title, message].filter(Boolean).join('\n\n'));
  else Alert.alert(title, message);
}

export function confirm(title: string, message: string, confirmLabel = 'Confirmar', destructive = false): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(!!(globalThis as any).confirm?.(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}

/** Ejecuta una acción mostrando el error de forma comprensible. Devuelve true si tuvo éxito. */
export async function attempt(fn: () => Promise<unknown>, success?: string): Promise<boolean> {
  try {
    await fn();
    if (success) notify(success);
    return true;
  } catch (e) {
    notify('No se pudo completar', errorMessage(e));
    return false;
  }
}
