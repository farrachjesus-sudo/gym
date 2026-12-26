/** Preguntas del chat de fisioterapia. No diagnostica: ordena la información para el fisioterapeuta y detecta señales de alarma. */
export const ZONES = ['Cuello', 'Hombro', 'Codo', 'Muñeca o mano', 'Espalda alta', 'Espalda baja', 'Cadera', 'Rodilla', 'Tobillo o pie', 'Otra zona'];
export const SINCE = ['Hoy', 'Hace unos días', 'Hace semanas', 'Hace más de un mes'];
export const RED_FLAGS = [
  'Dolor en el pecho o falta de aire',
  'Golpe fuerte en la cabeza o me desmayé',
  'Perdí fuerza o sensibilidad',
  'La zona se ve deformada o no puedo apoyarla',
  'Tengo fiebre',
];
export const EMERGENCY = 'Si tienes dolor en el pecho, falta de aire, desmayo o una lesión grave, llama al 911 ahora.';

export interface Intake { zone: string; since: string; level: number | null; flags: string[]; note: string }
export const EMPTY_INTAKE: Intake = { zone: '', since: '', level: null, flags: [], note: '' };

export function advice(i: Pick<Intake, 'level' | 'flags'>): 'urgente' | 'medico' | 'normal' {
  if (i.flags.includes(RED_FLAGS[0]) || i.flags.includes(RED_FLAGS[1])) return 'urgente';
  return i.flags.length || (i.level ?? 0) >= 8 ? 'medico' : 'normal';
}
export const ADVICE_TEXT = {
  urgente: '🚨 Deja de entrenar y llama al 911 o ve a emergencias ahora. No esperes la respuesta de este chat.',
  medico: '⚠️ No entrenes esa zona y busca atención médica hoy. Igual le aviso al fisioterapeuta.',
  normal: 'Mientras te responden, no entrenes con dolor. Si empeora, busca atención médica.',
} as const;

export function intakeText(i: Intake): string {
  return [
    `Zona: ${i.zone}`, `Desde: ${i.since.toLowerCase()}`, `Dolor: ${i.level} de 10`,
    `Señales de alarma: ${i.flags.length ? i.flags.join('; ') : 'ninguna'}`, i.note.trim() ? `Detalle: ${i.note.trim()}` : '',
  ].filter(Boolean).join('\n');
}
