/**
 * Ranuras de fotografía. La app no incluye fotos de terceros: añade aquí fotografías PROPIAS
 * o con licencia comercial verificada (ver assets/images/README.md).
 *
 * Ejemplo:
 *   hero: require('../../assets/images/hero.jpg'),
 *
 * Mientras una ranura sea null se muestra el arte vectorial de la marca.
 */
import type { ImageSourcePropType } from 'react-native';

export type PhotoSlot = 'hero' | 'boxeo' | 'fuerza' | 'preparacion' | 'funcional' | 'enrollment' | 'coach';

export const PHOTOS: Record<PhotoSlot, ImageSourcePropType | null> = {
  hero: null,
  boxeo: null,
  fuerza: null,
  preparacion: null,
  funcional: null,
  enrollment: null,
  coach: null,
};
