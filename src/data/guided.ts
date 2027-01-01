/**
 * Rutinas listas para «¿Qué quieres practicar?»: el cliente elige el tema y la app usa su condición física. Vienen con la app
 * (no ocupan la tabla de rutinas). Solo usan ejercicios del catálogo; el entrenador puede copiarlas, cambiarlas y asignarlas.
 * Un ejercicio no se repite dentro de una rutina: el registro de series va por ejercicio.
 */
import type { Area, Exercise, Routine, RoutineItem } from '../domain/models';

export type GuidedLevel = 'inicial' | 'intermedio' | 'avanzado';
export const LEVEL_LABEL: Record<GuidedLevel, string> = { inicial: 'Principiante', intermedio: 'Intermedio', avanzado: 'Avanzado' };
export const LEVELS = Object.keys(LEVEL_LABEL) as GuidedLevel[];

type Row = [id: string, sets: number, reps: string, restSec: number, notes?: string];
interface Theme { id: string; label: string; icon: string; area: Area; description: string; timer?: string; inicial: Row[]; intermedio: Row[] }

const WARM_UP: Row = ['fn-movilidad', 1, '5 min', 30, 'Calentamiento'];

export const THEMES: Theme[] = [
  {
    id: 'boxeo', label: 'Boxeo', icon: 'hand-left-outline', area: 'boxeo', description: 'Golpes, combinaciones y saco.', timer: 'tp-boxeo',
    inicial: [['bx-guardia', 2, '1 min', 30], ['bx-desplaz', 2, '2 min', 45], ['bx-jab', 3, '2 min', 60], ['bx-jabcross', 3, '2 min', 60], ['bx-sombra', 2, '2 min', 60, 'Une todo, despacio']],
    intermedio: [['pf-comba', 3, '2 min', 45], ['bx-sombra', 2, '3 min', 60], ['bx-123', 3, '3 min', 60], ['bx-cuerpo', 3, '3 min', 60], ['bx-saco', 3, '3 min', 60]],
  },
  {
    id: 'defensa', label: 'Defensa y pies', icon: 'shield-outline', area: 'boxeo', description: 'Guardia, movimiento y esquivas.', timer: 'tp-boxeo',
    inicial: [['bx-guardia', 2, '1 min', 30], ['bx-desplaz', 3, '2 min', 45], ['pf-escalera', 4, '30 s', 45], ['bx-jab', 2, '2 min', 60, 'Golpea y sal'], ['bx-sombra', 2, '2 min', 60]],
    intermedio: [['pf-comba', 3, '2 min', 45], ['bx-desplaz', 3, '2 min', 45], ['bx-defensa', 4, '2 min', 60], ['bx-gancho', 3, '2 min', 60, 'Esquiva y responde'], ['bx-sombra', 3, '3 min', 60]],
  },
  {
    id: 'piernas', label: 'Piernas', icon: 'walk-outline', area: 'fuerza', description: 'Muslos, glúteos y pantorrillas.',
    inicial: [['fz-sentadilla-goblet', 3, '10-12', 75], ['pi-step-up', 3, '8-10 por pierna', 75], ['pi-puente-unipodal', 2, '8-10 por pierna', 60], ['pi-gemelos', 3, '12-15', 45], ['pi-wall-sit', 3, '20-30 s', 60]],
    intermedio: [['fz-sentadilla', 4, '6-8', 120, 'Con topes de seguridad'], ['fz-pesomuerto', 3, '8-10', 90], ['pi-bulgara', 3, '8-10 por pierna', 75], ['fz-hipthrust', 3, '10-12', 75], ['pi-gemelos', 3, '12-15', 45]],
  },
  {
    id: 'brazos', label: 'Brazos', icon: 'barbell-outline', area: 'fuerza', description: 'Bíceps, tríceps y hombros.',
    inicial: [['br-curl', 3, '10-12', 60], ['br-extension-cabeza', 3, '10-12', 60], ['br-martillo', 2, '10-12', 60], ['br-elev-lateral', 3, '12', 60], ['br-flexiones', 3, '6-10', 75, 'Apoya las rodillas si lo necesitas']],
    intermedio: [['br-curl-barra', 4, '8-10', 75], ['br-press-frances', 3, '8-10', 75], ['br-arnold', 3, '8-10', 75], ['br-concentrado', 3, '10-12 por brazo', 60], ['br-diamante', 3, '6-10', 75]],
  },
  {
    id: 'superior', label: 'Pecho y espalda', icon: 'body-outline', area: 'fuerza', description: 'Empujar, tirar y buena postura.',
    inicial: [['fz-remo', 3, '10-12 por lado', 75], ['br-flexiones', 3, '6-10', 75, 'Apoya las rodillas si lo necesitas'], ['bd-face-pull', 3, '12-15', 60], ['bd-pull-apart', 2, '12-15', 45], ['pf-plancha', 3, '20-30 s', 45]],
    intermedio: [['fz-press-banca', 4, '6-8', 120, 'Siempre con asistente o topes'], ['fz-remo', 4, '8-10 por lado', 75], ['fz-press-militar', 3, '8-10', 90], ['bd-face-pull', 3, '12-15', 60], ['br-fondos-banco', 3, '8-12', 60]],
  },
  {
    id: 'cardio', label: 'Resistencia', icon: 'pulse-outline', area: 'preparacion', description: 'Corazón, velocidad y coordinación.',
    inicial: [['pf-comba', 4, '45 s', 45], ['pf-skipping', 4, '20 s', 40], ['pf-shuttle', 4, '20 s', 60, 'A ritmo cómodo'], ['fn-mountain', 3, '20 s', 45], ['pf-plancha', 3, '20 s', 45]],
    intermedio: [['pf-comba', 4, '2 min', 45], ['pf-sprints', 6, '15 m', 75], ['pf-shuttle', 4, '30 s', 60], ['pf-cajon', 4, '5', 75, 'Baja caminando, no saltes al bajar'], ['fn-burpee', 4, '30 s', 45]],
  },
  {
    id: 'funcional', label: 'Funcional', icon: 'flash-outline', area: 'funcional', description: 'Pesas rusas, sacos, balón y cuerdas.',
    inicial: [['kb-granjero', 3, '30 s', 60], ['bm-slam', 3, '8', 60], ['sa-remo', 3, '10', 60], ['cu-ondas', 4, '20 s', 45], ['pf-dead-bug', 3, '8 por lado', 45]],
    intermedio: [['fn-kb-swing', 4, '12-15', 75], ['sa-cargada', 4, '5 por lado', 75], ['bm-wall-ball', 4, '10-12', 60], ['cu-golpes', 4, '20 s', 45], ['fn-burpee', 3, '8', 75]],
  },
  {
    id: 'abdomen', label: 'Abdomen', icon: 'fitness-outline', area: 'preparacion', description: 'Abdomen fuerte y espalda estable.',
    inicial: [['pf-dead-bug', 3, '8 por lado', 45], ['pf-bird-dog', 3, '8 por lado', 45], ['pf-plancha', 3, '20-30 s', 45], ['pf-plancha-lateral', 2, '15-20 s por lado', 45], ['pf-pallof', 2, '10 por lado', 45]],
    intermedio: [['pf-plancha', 3, '45 s', 45], ['pf-plancha-lateral', 3, '30 s por lado', 45], ['pf-pallof', 3, '12 por lado', 45], ['bm-giro-ruso', 3, '10 por lado', 45], ['sa-arrastre', 3, '6 por lado', 60]],
  },
];

export const guidedId = (theme: string, level: GuidedLevel) => `guia-${theme}-${level}`;
export const isGuided = (id: string) => id.startsWith('guia-');

/** Rutina lista a partir de su id. Omite los ejercicios que el entrenador quitó de la biblioteca. */
export function guidedRoutine(id: string, exercises: Pick<Exercise, 'id'>[]): Routine | undefined {
  const [, themeId, level] = id.split('-') as [string, string, GuidedLevel];
  const t = THEMES.find((x) => x.id === themeId);
  if (!isGuided(id) || !t || !LEVELS.includes(level)) return undefined;
  const have = new Set(exercises.map((e) => e.id));
  // Avanzado: los ejercicios de intermedio con una serie más en los que ya llevan 3 o más.
  const rows = level === 'inicial' ? t.inicial : t.intermedio.map((r): Row => (level === 'avanzado' && r[1] >= 3 ? [r[0], r[1] + 1, r[2], r[3], r[4]] : r));
  const items = [WARM_UP, ...rows].filter((r) => have.has(r[0]))
    .map(([exerciseId, sets, reps, restSec, notes]): RoutineItem => ({ exerciseId, sets, reps, restSec, ...(notes ? { notes } : {}) }));
  if (items.length < 3) return undefined;
  return { id, name: `${t.label} · ${LEVEL_LABEL[level]}`, area: t.area, description: t.description, clientIds: [], items, timerPresetId: t.timer, updatedAt: '' };
}

/** Nivel según la condición física del registro. Con 2 personas manda la que tiene menos experiencia; sin dato, principiante. */
export function levelFrom(experience: string | undefined): GuidedLevel {
  const s = (experience ?? '').toLowerCase();
  if (!/intermedi|avanzad/.test(s) || /principiante|ninguna/.test(s)) return 'inicial';
  return /intermedi/.test(s) ? 'intermedio' : 'avanzado';
}
