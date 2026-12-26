/**
 * Motor del cronómetro de intervalos.
 *
 * Fiabilidad: el estado NO se basa en contar "ticks" (que Android congela o retrasa en segundo
 * plano, en llamadas o con la pantalla apagada). Se guarda un ancla de un reloj monótono y el tiempo
 * acumulado; la fase actual se DERIVA de forma pura a partir del tiempo transcurrido.
 * Así, al volver a la app tras una interrupción, el cronómetro muestra exactamente dónde debe estar.
 */

export type PhaseKind = 'prep' | 'work' | 'rest';

export interface TimerConfig {
  prepSec: number;
  workSec: number;
  restSec: number;
  cycles: number;
  exercises: string[];
}

export interface Phase {
  kind: PhaseKind;
  durationMs: number;
  cycle: number; // 1-based (0 en preparación)
  exercise: string; // ejercicio de esta fase (o del siguiente trabajo en prep/rest)
  exerciseIndex: number;
}

export type RunStatus = 'idle' | 'running' | 'paused' | 'finished';

export interface RunState {
  status: RunStatus;
  /** Reloj monótono en el último INICIAR/CONTINUAR. */
  anchorMs: number | null;
  /** Milisegundos acumulados antes del ancla actual. */
  accumulatedMs: number;
}

export interface Snapshot {
  status: RunStatus;
  phaseIndex: number;
  phase: Phase | null;
  remainingMs: number;
  phaseProgress: number; // 0..1 transcurrido de la fase
  totalElapsedMs: number;
  totalMs: number;
  cycle: number;
  cycles: number;
  exercise: string;
  next: string | null;
}

export const IDLE: RunState = { status: 'idle', anchorMs: null, accumulatedMs: 0 };

export function sanitizeConfig(c: TimerConfig): TimerConfig {
  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v || 0)));
  const exercises = c.exercises.map((e) => e.trim()).filter(Boolean);
  return {
    prepSec: clamp(c.prepSec, 0, 600),
    workSec: clamp(c.workSec, 5, 3600),
    restSec: clamp(c.restSec, 0, 1800),
    cycles: clamp(c.cycles, 1, 50),
    exercises: exercises.length ? exercises : ['TRABAJO'],
  };
}

/** Construye la secuencia: preparación → (trabajo ej1, descanso, trabajo ej2, ...) × ciclos. Sin descanso final. */
export function buildPhases(raw: TimerConfig): Phase[] {
  const c = sanitizeConfig(raw);
  const phases: Phase[] = [];
  if (c.prepSec > 0) {
    phases.push({ kind: 'prep', durationMs: c.prepSec * 1000, cycle: 0, exercise: c.exercises[0], exerciseIndex: 0 });
  }
  for (let cycle = 1; cycle <= c.cycles; cycle++) {
    c.exercises.forEach((exercise, i) => {
      phases.push({ kind: 'work', durationMs: c.workSec * 1000, cycle, exercise, exerciseIndex: i });
      const isLast = cycle === c.cycles && i === c.exercises.length - 1;
      if (!isLast && c.restSec > 0) {
        const nextIdx = (i + 1) % c.exercises.length;
        phases.push({ kind: 'rest', durationMs: c.restSec * 1000, cycle, exercise: c.exercises[nextIdx], exerciseIndex: nextIdx });
      }
    });
  }
  return phases;
}

export function totalDurationMs(phases: Phase[]): number {
  return phases.reduce((s, p) => s + p.durationMs, 0);
}

export function elapsedMs(run: RunState, nowMs: number): number {
  const live = run.status === 'running' && run.anchorMs != null ? Math.max(0, nowMs - run.anchorMs) : 0;
  return run.accumulatedMs + live;
}

/**
 * En trabajo: el siguiente trabajo. En preparación/descanso, la fase ya muestra el ejercicio
 * inminente, así que "SIGUIENTE" es el trabajo posterior a ese.
 */
function nextWorkExercise(phases: Phase[], fromIndex: number): string | null {
  let anchor = fromIndex;
  if (phases[fromIndex].kind !== 'work') {
    anchor = phases.findIndex((p, i) => i > fromIndex && p.kind === 'work');
    if (anchor === -1) return null;
  }
  const next = phases.find((p, i) => i > anchor && p.kind === 'work');
  return next ? next.exercise : null;
}

export function snapshot(phases: Phase[], run: RunState, nowMs: number, cycles: number): Snapshot {
  const totalMs = totalDurationMs(phases);
  const elapsed = Math.min(elapsedMs(run, nowMs), totalMs);
  const finished = run.status === 'finished' || (run.status !== 'idle' && elapsed >= totalMs);

  if (finished || phases.length === 0) {
    const last = phases[phases.length - 1] ?? null;
    return {
      status: 'finished', phaseIndex: phases.length - 1, phase: last, remainingMs: 0, phaseProgress: 1,
      totalElapsedMs: totalMs, totalMs, cycle: cycles, cycles, exercise: last?.exercise ?? '', next: null,
    };
  }

  let acc = 0;
  let index = 0;
  for (; index < phases.length; index++) {
    if (elapsed < acc + phases[index].durationMs) break;
    acc += phases[index].durationMs;
  }
  const phase = phases[index];
  const into = elapsed - acc;
  return {
    status: run.status,
    phaseIndex: index,
    phase,
    remainingMs: phase.durationMs - into,
    phaseProgress: phase.durationMs ? into / phase.durationMs : 1,
    totalElapsedMs: elapsed,
    totalMs,
    cycle: Math.max(1, phase.cycle),
    cycles,
    exercise: phase.exercise,
    next: nextWorkExercise(phases, index),
  };
}

// --- Transiciones (puras) ---
export const start = (now: number): RunState => ({ status: 'running', anchorMs: now, accumulatedMs: 0 });
export function pause(run: RunState, now: number): RunState {
  if (run.status !== 'running') return run;
  return { status: 'paused', anchorMs: null, accumulatedMs: elapsedMs(run, now) };
}
export function resume(run: RunState, now: number): RunState {
  if (run.status !== 'paused') return run;
  return { status: 'running', anchorMs: now, accumulatedMs: run.accumulatedMs };
}
export const reset = (): RunState => IDLE;
export function finish(run: RunState, now: number, totalMs: number): RunState {
  return { status: 'finished', anchorMs: null, accumulatedMs: Math.min(totalMs, elapsedMs(run, now)) };
}

/**
 * Copia para el disco. El reloj monótono no sirve entre dos arranques de la app, así que se guarda el tiempo ya
 * transcurrido y la hora real; esta solo se usa para recuperar un entrenamiento que el sistema cerró.
 */
export interface SavedRun { running: boolean; elapsedMs: number; savedAtWall: number }
export const saveRun = (run: RunState, now: number, wall: number): SavedRun => ({ running: run.status === 'running', elapsedMs: elapsedMs(run, now), savedAtWall: wall });
export const restoreRun = (s: SavedRun, wall: number): RunState => ({
  status: 'paused', anchorMs: null, accumulatedMs: s.elapsedMs + (s.running ? Math.max(0, wall - s.savedAtWall) : 0),
});

/** "1:00", "12:05", "1:02:03". Redondea hacia arriba para no mostrar 0:00 con tiempo restante. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const PHASE_LABEL: Record<PhaseKind, string> = { prep: 'PREPARADO', work: 'TRABAJO', rest: 'DESCANSO' };
