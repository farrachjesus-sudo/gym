/**
 * LIVE TRAINING: consulta de la técnica durante el entrenamiento.
 *
 * Este módulo NO conoce el cronómetro: solo recibe el nombre del ejercicio activo y del siguiente.
 * Nada de lo que ocurre aquí (abrir, pausar, minimizar, cerrar) puede cambiar los tiempos.
 */
import type { Exercise } from './models';

export type DockView = 'closed' | 'open' | 'mini';
export type DockTab = 'current' | 'next';
export interface DockState { view: DockView; tab: DockTab }
export type DockAction = { type: 'open'; tab?: DockTab } | { type: 'minimize' } | { type: 'close' } | { type: 'tab'; tab: DockTab };

export const DOCK_CLOSED: DockState = { view: 'closed', tab: 'current' };

export function dockReducer(s: DockState, a: DockAction): DockState {
  switch (a.type) {
    case 'open': return { view: 'open', tab: a.tab ?? (s.view === 'closed' ? 'current' : s.tab) };
    case 'minimize': return s.view === 'open' ? { ...s, view: 'mini' } : s;
    case 'close': return DOCK_CLOSED;
    case 'tab': return s.view === 'closed' ? s : { ...s, tab: a.tab };
  }
}

const STOP = new Set(['con', 'de', 'del', 'la', 'el', 'los', 'las', 'al', 'a', 'en', 'y', 'un', 'una']);
/** Nombres de los programas de fábrica que se escriben distinto en la biblioteca. */
const ALIASES: Record<string, string> = { 'sprint sitio': 'pf-skipping' };

const tokens = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));

/**
 * Busca en la biblioteca el ejercicio escrito en el cronómetro ("SENTADILLAS", "SWING KETTLEBELL").
 * Si hay duda entre varios devuelve undefined: es mejor no mostrar técnica que mostrar la equivocada.
 */
export function findExercise(name: string | null | undefined, library: Exercise[]): Exercise | undefined {
  const q = tokens(name ?? '');
  if (!q.length) return undefined;
  const key = q.join(' ');
  const full = library.find((e) => tokens(e.name).join(' ') === key);
  if (full) return full;
  const short = library.filter((e) => tokens(e.name.replace(/\(.*?\)/g, '')).join(' ') === key);
  if (short.length === 1) return short[0];
  const alias = ALIASES[key] && library.find((e) => e.id === ALIASES[key]);
  if (alias) return alias;
  const ranked = library.map((e) => ({ e, t: tokens(e.name) })).filter(({ t }) => q.every((w) => t.includes(w)))
    .sort((a, b) => a.t.length - b.t.length);
  if (!ranked.length || (ranked[1] && ranked[1].t.length === ranked[0].t.length)) return undefined;
  return ranked[0].e;
}
