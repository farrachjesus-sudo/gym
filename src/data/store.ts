/**
 * Almacén local persistente (AsyncStorage). Implementación del modo "un dispositivo / sin conexión".
 * Toda escritura pasa por src/data/api.ts, que aplica las reglas de autorización por rol
 * (en modo en línea las mismas reglas las aplica el servidor: supabase/migrations/).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Database } from '../domain/models';
import { CATALOG_V2_IDS, CATALOG_VERSION, emptyDatabase, EXERCISES } from './seed';

const KEY = 'farrach.db.v1';
let db: Database = emptyDatabase();
let ready = false;
const listeners = new Set<() => void>();
let saving: Promise<void> = Promise.resolve();
/** En modo en línea la base es una CACHÉ en memoria de lo que el servidor permite ver; no se guarda en el teléfono. */
let persist = true;

/** Modo en línea: caché en memoria, vacía hasta sincronizar con el servidor. */
export function initMemoryStore(): void {
  persist = false;
  if (!ready) { ready = true; emit(); }
}

/** Sustituye colecciones completas con lo que llegó del servidor. */
export function replaceDb(patch: Partial<Database>): void {
  db = { ...db, ...patch };
  emit();
}

/** Vacía la caché (al cerrar sesión en modo en línea). */
export function resetCache(): void {
  db = { ...emptyDatabase(), exercises: [], routines: [], timerPresets: [] };
  emit();
}

export async function initStore(): Promise<void> {
  if (ready) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Database;
      db = { ...emptyDatabase(), ...parsed };
      if (!parsed.exercises?.length) db.exercises = EXERCISES;
      else if ((parsed.catalogVersion ?? 1) < 2) {
        // Instalación anterior: añade una sola vez los ejercicios nuevos del catálogo, sin tocar los existentes.
        const have = new Set(db.exercises.map((e) => e.id));
        db.exercises = [...db.exercises, ...EXERCISES.filter((e) => CATALOG_V2_IDS.includes(e.id) && !have.has(e.id))];
      }
      db.catalogVersion = CATALOG_VERSION;
    }
  } catch (e) {
    console.warn('No se pudo leer la base local; se inicia vacía.', e);
  }
  ready = true;
  emit();
}

function emit() {
  listeners.forEach((l) => l());
}

export function getDb(): Database {
  return db;
}

/**
 * Aplica una mutación y persiste. Tras la mutación se copian superficialmente todas las
 * colecciones para que los componentes detecten el cambio de identidad.
 */
export function mutate(fn: (draft: Database) => void): void {
  const draft: Database = { ...db };
  fn(draft);
  for (const k of Object.keys(draft) as (keyof Database)[]) {
    const v = draft[k];
    if (Array.isArray(v)) (draft as any)[k] = [...v];
  }
  draft.preferences = { ...draft.preferences };
  db = draft;
  emit();
  if (!persist) return;
  const snapshot = JSON.stringify(db);
  saving = saving.then(() => AsyncStorage.setItem(KEY, snapshot)).catch((e) => console.warn('Error al guardar', e));
}

export function flush(): Promise<void> {
  return saving;
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useDb(): Database {
  return useSyncExternalStore(subscribe, getDb, getDb);
}

export const isStoreReady = () => ready;

/** Borra TODOS los datos de la app en este dispositivo (eliminación de la cuenta del administrador). */
export async function wipeStore(): Promise<void> {
  db = emptyDatabase();
  emit();
  await saving;
  if (persist) await AsyncStorage.clear();
}

/** Exporta la base completa (copia de seguridad del administrador). */
export const exportJson = () => JSON.stringify(db, null, 2);
