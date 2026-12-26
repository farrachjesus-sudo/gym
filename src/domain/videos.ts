import type { ExerciseVideo } from './models';

/** Criterios que una persona debe confirmar antes de publicar. El servidor exige los mismos (videos_oficiales.sql). */
export const VIDEO_CRITERIA = [
  { key: 'identidad', label: 'Identidad visual', hint: 'Negro, dorado y blanco, logo oficial, fondo limpio y sin efectos que distraigan.' },
  { key: 'original', label: 'Producción original', hint: 'Grabado por Farrach Performance. Sin videos de stock, redes u otros entrenadores.' },
  { key: 'calidad', label: 'Calidad audiovisual', hint: 'Buena luz, imagen estable, enfoque nítido y audio limpio.' },
  { key: 'contenido', label: 'Contenido completo', hint: 'Nombre, posición inicial, ejecución, fases, respiración, errores frecuentes, seguridad y otra vista si hace falta.' },
  { key: 'precision', label: 'Precisión técnica', hint: 'El movimiento es correcto y coincide con las instrucciones del ejercicio.' },
  { key: 'validacion', label: 'Validación humana', hint: 'Una persona capacitada vio el video completo y aprueba la técnica.' },
  { key: 'compatibilidad', label: 'Compatibilidad móvil', hint: 'Lo reproduje completo aquí, en el teléfono, y se ve y se oye bien.' },
  { key: 'asociacion', label: 'Ejercicio correcto', hint: 'El video muestra exactamente este ejercicio.' },
] as const;
export type VideoCriterion = (typeof VIDEO_CRITERIA)[number]['key'];
export type VideoChecklist = Partial<Record<VideoCriterion, boolean>>;

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const VIDEO_BITRATE = 2_500_000;
/** Alto al convertir: reduce 4K hasta el mínimo de 1080 × 1920 sin deformar ni ampliar. Siempre par, como pide H.264. */
export const targetHeight = (w: number, h: number) => Math.ceil((h * Math.min(1, Math.max(1080 / w, 1920 / h))) / 2) * 2;

export interface VideoInfo { width: number; height: number; durationSec: number; sizeBytes?: number | null; mimeType?: string | null }
/** Problemas que impiden usar el video, y avisos que solo se recomiendan corregir. */
export function checkVideo(v: VideoInfo): { errors: string[]; warnings: string[] } {
  const errors: string[] = [], warnings: string[] = [];
  if (v.mimeType && v.mimeType !== 'video/mp4') errors.push('Debe ser un archivo MP4 (H.264), que se reproduce en Android y iPhone.');
  if (v.width >= v.height) errors.push('Debe ser vertical (9:16).');
  else if (v.width < 1080 || v.height < 1920) errors.push(`La resolución es ${v.width} × ${v.height}. El mínimo es 1080 × 1920.`);
  if (!(v.durationSec > 0)) errors.push('No se pudo leer la duración del video.');
  if (v.sizeBytes != null && v.sizeBytes > MAX_VIDEO_BYTES) errors.push('Supera los 50 MB. Grábalo más corto o expórtalo a 1080p con menos calidad.');
  if (v.durationSec > 0 && (v.durationSec < 20 || v.durationSec > 60)) warnings.push(`Dura ${Math.round(v.durationSec)} s. Lo recomendado es de 20 a 60 s.`);
  if (v.sizeBytes != null && v.sizeBytes > 20 * 1024 * 1024 && v.sizeBytes <= MAX_VIDEO_BYTES) warnings.push('Pesa más de 20 MB: tardará más en cargar con datos móviles.');
  return { errors, warnings };
}

export const missingCriteria = (c: VideoChecklist) => VIDEO_CRITERIA.filter((x) => c[x.key] !== true);
/** El video oficial de un ejercicio: el único publicado. */
export const officialVideo = (videos: ExerciseVideo[] | undefined, exerciseId: string | undefined) =>
  exerciseId ? videos?.find((v) => v.exerciseId === exerciseId && v.status === 'publicado') : undefined;

export const VIDEO_STATUS_LABEL: Record<ExerciseVideo['status'], string> = { revision: 'En revisión', aprobado: 'Aprobado', publicado: 'Publicado', retirado: 'Retirado' };
