/**
 * Contenido inicial: biblioteca técnica de ejercicios, cronómetros y rutinas plantilla.
 * NO contiene clientes ni precios: los precios de sesiones/paquetes los define el administrador.
 */
import type { Database, Exercise, Routine, TimerPreset } from '../domain/models';
import { EXTRA_EXERCISES } from './seed-extra';

const ex = (
  id: string, name: string, area: Exercise['area'], category: string, level: Exercise['level'],
  equipment: string, muscles: string, instructions: string[], safety: string[],
): Exercise => ({ id, name, area, category, level, equipment, muscles, instructions, safety });

const BASE_EXERCISES: Exercise[] = [
  // ---------- BOXEO TÉCNICO ----------
  ex('bx-guardia', 'Guardia', 'boxeo', 'Fundamentos', 'inicial', 'Ninguno', 'Hombros, core',
    ['Pies a la anchura de hombros, pie adelantado apuntando al frente y el trasero a 45°.', 'Rodillas ligeramente flexionadas; peso repartido 50/50.', 'Manos a la altura de los pómulos, codos pegados a las costillas.', 'Mentón abajo, mirada al frente por encima de los guantes.'],
    ['No cruzar los pies.', 'Mantener la respiración: exhalar al golpear.']),
  ex('bx-jab', 'Jab', 'boxeo', 'Golpes rectos', 'inicial', 'Guantes / vendas', 'Deltoides, tríceps, serrato',
    ['Desde la guardia, extiende el brazo adelantado en línea recta.', 'Gira el puño al final (nudillos arriba) y lleva el hombro a proteger el mentón.', 'Regresa por la misma línea a la guardia, más rápido de lo que salió.'],
    ['No bloquear el codo en extensión completa.', 'La mano trasera permanece en el pómulo.']),
  ex('bx-cross', 'Cross', 'boxeo', 'Golpes rectos', 'inicial', 'Guantes / vendas', 'Pectoral, tríceps, oblicuos, glúteo',
    ['Gira el pie trasero (talón hacia afuera) e impulsa la cadera.', 'Rota el tronco y extiende el brazo trasero en línea recta.', 'El peso pasa al pie adelantado sin inclinar la cabeza más allá de la rodilla.', 'Regresa a la guardia.'],
    ['La potencia nace del suelo y la cadera, no del hombro.', 'Evitar hiperextender el codo.']),
  ex('bx-jabcross', 'Jab-Cross (1-2)', 'boxeo', 'Combinaciones', 'inicial', 'Guantes', 'Cadena completa',
    ['Lanza el jab y, en su retorno, el cross.', 'Mantén ritmo y regreso a guardia después de cada golpe.', 'Trabaja en series de 3 minutos.'],
    ['Prioriza técnica sobre velocidad.']),
  ex('bx-gancho', 'Gancho', 'boxeo', 'Golpes curvos', 'intermedio', 'Guantes', 'Oblicuos, deltoides',
    ['Codo a 90°, antebrazo paralelo al suelo.', 'Rota cadera y pie del mismo lado; el brazo acompaña como un bloque.', 'Puño vertical u horizontal según distancia.'],
    ['No abrir el gancho de forma amplia ("telegrafiar").', 'La otra mano cubre el mentón.']),
  ex('bx-uppercut', 'Uppercut', 'boxeo', 'Golpes ascendentes', 'intermedio', 'Guantes', 'Bíceps, core, piernas',
    ['Flexiona ligeramente rodillas y deja caer el hombro del lado que golpea.', 'Empuja desde las piernas y rota la cadera hacia arriba.', 'Puño con palma hacia ti, recorrido corto.'],
    ['No bajar la mano antes de lanzar.']),
  ex('bx-defensa', 'Defensa: bloqueos, rodadas y esquivas', 'boxeo', 'Defensa', 'intermedio', 'Ninguno / compañero', 'Core, piernas',
    ['Bloqueo: absorbe con guantes y antebrazos sin perder la guardia.', 'Esquiva lateral: mueve la cabeza fuera de la línea flexionando rodillas.', 'Rodada (U): baja con las piernas y sal al otro lado del golpe.'],
    ['Nunca bajes la mirada.', 'Movimiento desde las piernas, no doblando la espalda.']),
  ex('bx-desplaz', 'Desplazamientos', 'boxeo', 'Juego de pies', 'inicial', 'Ninguno', 'Gemelos, cuádriceps',
    ['Avanza moviendo primero el pie adelantado; atrás, primero el trasero.', 'Laterales: el pie del lado hacia el que vas se mueve primero.', 'Pasos cortos, sin cruzar ni juntar los pies.'],
    ['Mantén la base y la guardia en todo momento.']),
  ex('bx-manoplas', 'Trabajo con manoplas', 'boxeo', 'Manoplas', 'intermedio', 'Manoplas, guantes', 'Cadena completa',
    ['El entrenador marca combinaciones con las manoplas.', 'Golpea al centro de la manopla y vuelve a guardia.', 'Incluye defensas cuando el entrenador contraataca.'],
    ['Vendas y guantes obligatorios.', 'Hidratación entre rounds.']),
  ex('bx-saco', 'Trabajo con saco', 'boxeo', 'Saco', 'inicial', 'Saco, guantes, vendas', 'Cadena completa',
    ['Rounds de 2–3 minutos con 1 minuto de descanso.', 'Muévete alrededor del saco; no te quedes plantado.', 'Alterna series de volumen y series de potencia.'],
    ['Muñeca alineada con el antebrazo para evitar lesiones.']),
  // ---------- FUERZA E HIPERTROFIA ----------
  ex('fz-sentadilla', 'Sentadilla con barra', 'fuerza', 'Tren inferior', 'intermedio', 'Barra, rack', 'Cuádriceps, glúteos, core',
    ['Barra sobre trapecios, pies a la anchura de hombros.', 'Inspira, bloquea el core y desciende llevando la cadera atrás y abajo.', 'Rodillas en la línea de los pies; baja hasta donde mantengas la espalda neutra.', 'Sube empujando el suelo.'],
    ['Usa topes de seguridad en el rack.', 'No redondear la zona lumbar.']),
  ex('fz-sentadilla-goblet', 'Sentadillas (goblet)', 'fuerza', 'Tren inferior', 'inicial', 'Mancuerna / kettlebell', 'Cuádriceps, glúteos',
    ['Sujeta la mancuerna frente al pecho.', 'Desciende con el torso erguido y los codos entre las rodillas.', 'Sube sin despegar talones.'],
    ['Control en la bajada (2–3 s).']),
  ex('fz-pesomuerto', 'Peso muerto rumano', 'fuerza', 'Tren inferior', 'intermedio', 'Barra / mancuernas', 'Isquiotibiales, glúteos, erectores',
    ['Rodillas semiflexionadas, lleva la cadera hacia atrás.', 'La barra desciende pegada a los muslos.', 'Sube extendiendo la cadera, apretando glúteos.'],
    ['Espalda neutra todo el recorrido.']),
  ex('fz-press-banca', 'Press de banca', 'fuerza', 'Tren superior', 'intermedio', 'Barra, banco', 'Pectoral, tríceps, deltoides anterior',
    ['Escápulas retraídas y pies firmes en el suelo.', 'Baja la barra a la línea media del pecho con codos a ~45°.', 'Empuja hasta extender sin bloquear.'],
    ['Siempre con asistente o topes.']),
  ex('fz-remo', 'Remo con mancuerna', 'fuerza', 'Tren superior', 'inicial', 'Mancuerna, banco', 'Dorsales, romboides, bíceps',
    ['Apoya mano y rodilla en el banco, espalda neutra.', 'Tira del codo hacia la cadera.', 'Baja controlado.'],
    ['No rotar el tronco para ayudar.']),
  ex('fz-press-militar', 'Press militar', 'fuerza', 'Tren superior', 'intermedio', 'Barra / mancuernas', 'Deltoides, tríceps',
    ['De pie, glúteos y abdomen activos.', 'Empuja por encima de la cabeza pasando la barra cerca de la cara.', 'Termina con la barra sobre la mitad del pie.'],
    ['Evitar arquear la zona lumbar.']),
  ex('fz-dominadas', 'Dominadas', 'fuerza', 'Tren superior', 'avanzado', 'Barra fija / banda', 'Dorsales, bíceps',
    ['Agarre prono algo más ancho que los hombros.', 'Inicia deprimiendo escápulas y tira hasta pasar el mentón.', 'Baja completamente controlado.'],
    ['Usa bandas de asistencia si es necesario.']),
  ex('fz-zancadas', 'Zancadas', 'fuerza', 'Tren inferior', 'inicial', 'Mancuernas', 'Cuádriceps, glúteos',
    ['Paso largo al frente; ambas rodillas a ~90°.', 'Torso erguido; empuja con el pie delantero para volver.'],
    ['Rodilla delantera alineada con el pie.']),
  ex('fz-hipthrust', 'Hip thrust', 'fuerza', 'Tren inferior', 'intermedio', 'Barra, banco', 'Glúteos',
    ['Espalda alta apoyada en el banco, barra sobre la cadera (con protector).', 'Eleva la cadera hasta alinear tronco y muslos.', 'Pausa de 1 s arriba.'],
    ['Mentón recogido, no hiperextender la espalda.']),
  // ---------- PREPARACIÓN FÍSICA ----------
  ex('pf-comba', 'Salto a la comba', 'preparacion', 'Resistencia cardiovascular', 'inicial', 'Cuerda', 'Gemelos, coordinación',
    ['Saltos bajos sobre la parte delantera del pie.', 'Giro desde las muñecas, codos cerca del cuerpo.', 'Progresa: básico → alterno → doble.'],
    ['Superficie que amortigüe.']),
  ex('pf-sprints', 'Sprints cortos', 'preparacion', 'Velocidad', 'intermedio', 'Conos', 'Tren inferior',
    ['Sprints de 10–20 m a máxima intensidad.', 'Recuperación completa (1:5).'],
    ['Calentamiento progresivo previo obligatorio.']),
  ex('pf-escalera', 'Escalera de agilidad', 'preparacion', 'Agilidad y coordinación', 'inicial', 'Escalera', 'Tren inferior, coordinación',
    ['Patrones: dentro-dentro, lateral, ícaros.', 'Brazos acompañando el ritmo.'],
    ['Calidad del patrón antes que velocidad.']),
  ex('pf-plancha', 'Plancha', 'preparacion', 'Estabilidad y control corporal', 'inicial', 'Ninguno', 'Core',
    ['Antebrazos bajo hombros, cuerpo en línea.', 'Glúteos y abdomen activos, respiración continua.'],
    ['Detener si aparece dolor lumbar.']),
  ex('pf-pallof', 'Press Pallof', 'preparacion', 'Estabilidad', 'inicial', 'Banda / polea', 'Core antirrotación',
    ['De lado al anclaje, banda al pecho.', 'Extiende los brazos sin dejar que el tronco rote.'],
    ['Pelvis neutra.']),
  // ---------- FUNCIONAL ----------
  ex('fn-burpee', 'Burpees', 'funcional', 'HIIT', 'intermedio', 'Ninguno', 'Cuerpo completo',
    ['Sentadilla, manos al suelo, salta atrás a plancha.', 'Vuelve los pies y salta con extensión completa.'],
    ['Versión sin salto para principiantes.']),
  ex('fn-kb-swing', 'Swing con kettlebell', 'funcional', 'Acondicionamiento', 'intermedio', 'Kettlebell', 'Cadena posterior',
    ['Bisagra de cadera, kettlebell entre las piernas.', 'Extensión explosiva de cadera; los brazos solo guían.', 'Altura de pecho.'],
    ['No es una sentadilla ni un tirón de brazos.']),
  ex('fn-mountain', 'Mountain climbers', 'funcional', 'Intervalos', 'inicial', 'Ninguno', 'Core, hombros',
    ['Posición de plancha alta.', 'Lleva rodillas al pecho alternando con ritmo.'],
    ['Cadera estable, sin elevarla.']),
  ex('fn-movilidad', 'Movilidad de cadera y torácica', 'funcional', 'Movilidad', 'inicial', 'Esterilla', 'Cadera, columna torácica',
    ['90/90 de cadera: 8 transiciones por lado.', 'Rotaciones torácicas en cuadrupedia: 8 por lado.', 'Sentadilla profunda asistida: 60 s.'],
    ['Sin dolor; movimiento controlado.']),
  ex('fn-circuito', 'Circuito funcional', 'funcional', 'Circuitos', 'intermedio', 'Varios', 'Cuerpo completo',
    ['5 estaciones × 40 s de trabajo / 20 s de descanso.', 'Ejemplo: swing, flexiones, zancadas, remo con banda, plancha.'],
    ['Ajustar cargas al nivel del cliente.']),
];

/** Biblioteca completa que trae la app. */
export const EXERCISES: Exercise[] = [...BASE_EXERCISES, ...EXTRA_EXERCISES];
/** Sube cuando el catálogo crece: las instalaciones anteriores reciben los ejercicios nuevos una sola vez. */
export const CATALOG_VERSION = 2;
export const CATALOG_V2_IDS = EXTRA_EXERCISES.map((e) => e.id);

export const TIMER_PRESETS: TimerPreset[] = [
  { id: 'tp-boxeo', name: 'Rounds de boxeo 3×3 min', prepSec: 10, workSec: 180, restSec: 60, cycles: 3, exercises: ['JAB-CROSS'], sounds: true, music: true },
  { id: 'tp-mixto', name: 'Boxeo + fuerza', prepSec: 10, workSec: 60, restSec: 20, cycles: 3, exercises: ['JAB-CROSS', 'SENTADILLAS'], sounds: true, music: true },
  { id: 'tp-hiit', name: 'HIIT 40/20', prepSec: 10, workSec: 40, restSec: 20, cycles: 4, exercises: ['BURPEES', 'SWING KETTLEBELL', 'MOUNTAIN CLIMBERS'], sounds: true, music: true },
  { id: 'tp-tabata', name: 'Intervalos 20/10 × 8', prepSec: 10, workSec: 20, restSec: 10, cycles: 8, exercises: ['SPRINT EN SITIO'], sounds: true, music: true },
];

export const ROUTINE_TEMPLATES: Routine[] = [
  {
    id: 'rt-boxeo-base', name: 'Boxeo técnico · Base', area: 'boxeo', clientIds: [], updatedAt: new Date(0).toISOString(),
    description: 'Fundamentos de guardia, golpes rectos y desplazamiento.', timerPresetId: 'tp-boxeo',
    items: [
      { exerciseId: 'bx-guardia', sets: 2, reps: '2 min', restSec: 30 },
      { exerciseId: 'bx-desplaz', sets: 3, reps: '2 min', restSec: 45 },
      { exerciseId: 'bx-jabcross', sets: 3, reps: '3 min', restSec: 60 },
      { exerciseId: 'bx-saco', sets: 3, reps: '3 min', restSec: 60 },
    ],
  },
  {
    id: 'rt-fuerza-a', name: 'Fuerza general · A', area: 'fuerza', clientIds: [], updatedAt: new Date(0).toISOString(),
    description: 'Trabajo multiarticular de cuerpo completo.',
    items: [
      { exerciseId: 'fz-sentadilla', sets: 4, reps: '6-8', restSec: 120 },
      { exerciseId: 'fz-press-banca', sets: 4, reps: '6-8', restSec: 120 },
      { exerciseId: 'fz-remo', sets: 3, reps: '10-12', restSec: 90 },
      { exerciseId: 'fz-pesomuerto', sets: 3, reps: '8-10', restSec: 90 },
    ],
  },
  {
    id: 'rt-hiit', name: 'Acondicionamiento HIIT', area: 'funcional', clientIds: [], updatedAt: new Date(0).toISOString(),
    description: 'Intervalos de alta intensidad.', timerPresetId: 'tp-hiit',
    items: [
      { exerciseId: 'fn-burpee', sets: 4, reps: '40 s', restSec: 20 },
      { exerciseId: 'fn-kb-swing', sets: 4, reps: '40 s', restSec: 20 },
      { exerciseId: 'fn-mountain', sets: 4, reps: '40 s', restSec: 20 },
    ],
  },
];

export function emptyDatabase(): Database {
  return {
    schemaVersion: 1,
    users: [], enrollments: [], payments: [], prices: [],
    exercises: EXERCISES, routines: ROUTINE_TEMPLATES, timerPresets: TIMER_PRESETS,
    sessions: [], bookings: [], workoutLogs: [], measurements: [], messages: [], posts: [],
    preferences: {},
    catalogVersion: CATALOG_VERSION,
  };
}
