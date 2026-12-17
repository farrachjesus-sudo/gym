/**
 * Catálogo de pistas. Para sustituir la música por producciones finales basta con reemplazar
 * los archivos de assets/audio/ manteniendo los nombres (o cambiar los require aquí).
 * Formatos admitidos en Android: .mp3, .m4a (AAC), .ogg, .wav.
 */
import type { Ambience } from '../../domain/models';

export interface Track {
  id: Ambience;
  title: string;
  subtitle: string;
  bpm: number;
  source: number;
  /** Titular de derechos — debe permitir distribución comercial. */
  license: string;
}

export const TRACKS: Record<Ambience, Track> = {
  preparacion: {
    id: 'preparacion', title: 'MODO PREPARACIÓN', subtitle: 'Tensión cinematográfica progresiva', bpm: 84,
    source: require('../../../assets/audio/music_preparacion.wav'),
    license: 'Original FARRACH PERFORMANCE (generada con scripts/generate-audio.mjs)',
  },
  entrenamiento: {
    id: 'entrenamiento', title: 'MODO ENTRENAMIENTO', subtitle: 'Hip-hop cinematográfico · beat potente', bpm: 92,
    source: require('../../../assets/audio/music_entrenamiento.wav'),
    license: 'Original FARRACH PERFORMANCE (generada con scripts/generate-audio.mjs)',
  },
  finalizacion: {
    id: 'finalizacion', title: 'MODO FINALIZACIÓN', subtitle: 'Épica instrumental de victoria', bpm: 76,
    source: require('../../../assets/audio/music_finalizacion.wav'),
    license: 'Original FARRACH PERFORMANCE (generada con scripts/generate-audio.mjs)',
  },
};

export type Fx = 'countdown' | 'roundStart' | 'rest' | 'finish';
export const FX: Record<Fx, number> = {
  countdown: require('../../../assets/audio/fx_countdown.wav'),
  roundStart: require('../../../assets/audio/fx_round_start.wav'),
  rest: require('../../../assets/audio/fx_rest.wav'),
  finish: require('../../../assets/audio/fx_finish.wav'),
};
