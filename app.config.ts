import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dos apps desde el mismo código (ver src/data/variant.ts y eas.json):
 * - EXPO_PUBLIC_APP_VARIANT=entrenador → FARRACH COACH, paquete com.farrachperformance.coach.
 * - EXPO_PUBLIC_APP_VARIANT=cliente → FARRACH PERFORMANCE para clientes, con paquete propio.
 * Sin variable: la app completa de app.json.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const base = config as ExpoConfig;
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT;
  if (variant === 'entrenador') {
    // Paquete propio desde la 1.6.0: así no choca con versiones anteriores firmadas con otra clave.
    return {
      ...base,
      name: 'FARRACH COACH',
      scheme: 'farrachcoach',
      android: { ...base.android, package: 'com.farrachperformance.coach' },
      ios: { ...base.ios, bundleIdentifier: 'com.farrachperformance.coach' },
    };
  }
  // Versión web publicada en GitHub Pages (farrachjesus-sudo.github.io/gym): necesita la ruta base.
  const baseUrl = process.env.EXPO_BASE_URL;
  if (baseUrl) base.experiments = { ...base.experiments, baseUrl };
  if (variant === 'cliente') {
    return {
      ...base,
      name: 'FARRACH PERFORMANCE',
      scheme: 'farrachcliente',
      android: { ...base.android, package: 'com.farrachperformance.cliente' },
      ios: { ...base.ios, bundleIdentifier: 'com.farrachperformance.cliente' },
    };
  }
  return base;
};
