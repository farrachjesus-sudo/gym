/**
 * Configuración del backend en línea (Supabase).
 *
 * Si EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY están definidas al compilar, la app
 * funciona EN LÍNEA: cada cliente en su propio teléfono y los datos en el servidor.
 * Si no, funciona en MODO LOCAL (todo en este teléfono), como antes.
 *
 * La clave "anon" / "publishable" es pública por diseño: la seguridad la aplican las políticas RLS del
 * servidor (supabase/migrations). NUNCA pongas aquí la clave "service_role" / "secret".
 */
import 'react-native-url-polyfill/auto';
import * as Crypto from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

export const BACKEND_ENABLED = url.length > 0 && anonKey.length > 0;
/** Dirección de la función del servidor que procesa el pago con tarjeta (Tilopay). */
export const CARD_FUNCTION_URL = BACKEND_ENABLED ? `${url.replace(/\/$/, '')}/functions/v1/tilopay` : '';
export const PAYPAL_FUNCTION_URL = BACKEND_ENABLED ? `${url.replace(/\/$/, '')}/functions/v1/paypal` : '';
/** Qué formas de entrar están activadas (Google, Apple…). */
export const AUTH_SETTINGS_URL = `${url.replace(/\/$/, '')}/auth/v1/settings`;
export const PUBLIC_KEY = anonKey;
export const BACKEND_HOST = BACKEND_ENABLED ? url.replace(/^https?:\/\//, '').replace(/\/.*$/, '') : '';

// El teléfono no trae las funciones de cifrado del navegador que protegen la entrada con Google y Apple (PKCE).
if (Platform.OS !== 'web') {
  const g = globalThis as unknown as { crypto?: Record<string, unknown> };
  g.crypto ??= {};
  g.crypto.getRandomValues ??= Crypto.getRandomValues;
  g.crypto.subtle ??= { digest: (_: string, data: BufferSource) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data) };
}

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!BACKEND_ENABLED) throw new Error('Backend no configurado');
  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
        storageKey: 'farrach.auth.v1',
      },
    });
    // Renueva el token solo mientras la app está en primer plano (recomendación de Supabase para móviles).
    if (Platform.OS !== 'web') {
      AppState.addEventListener('change', (s) => {
        if (s === 'active') client!.auth.startAutoRefresh();
        else client!.auth.stopAutoRefresh();
      });
    }
  }
  return client;
}
