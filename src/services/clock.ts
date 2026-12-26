import { AppState } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { createClock } from '../domain/clock';

/** En Android: SystemClock.elapsedRealtime (modules/farrach-clock), monótono y cuenta también con el teléfono dormido. */
const native = requireOptionalNativeModule<{ now(): number }>('FarrachClock');
const fallback = createClock(() => performance.now(), () => Date.now());

if (!native) {
  AppState.addEventListener('change', (s) => { if (s === 'active') fallback.show(); else fallback.hide(); });
}

export const monotonicNow = (): number => (native ? native.now() : fallback.now());
