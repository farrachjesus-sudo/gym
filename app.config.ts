import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dos apps desde el mismo código (ver src/data/variant.ts y eas.json):
 * - EXPO_PUBLIC_APP_VARIANT=entrenador → FARRACH COACH. Mantiene el paquete original para que,
 *   al instalarla sobre la app anterior, se conserven los datos guardados en el teléfono.
 * - EXPO_PUBLIC_APP_VARIANT=cliente → FARRACH PERFORMANCE para clientes, con paquete propio.
 * Sin variable: la app completa de app.json.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const base = config as ExpoConfig;
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT;
  if (variant === 'entrenador') {
    return { ...base, name: 'FARRACH COACH' };
  }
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
