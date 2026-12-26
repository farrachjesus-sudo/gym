/**
 * Reloj para medir intervalos. Nunca retrocede y no depende de la hora del teléfono (que puede cambiar
 * por la red, el usuario o la zona horaria).
 *
 * Algunos navegadores detienen su reloj monótono mientras el teléfono duerme. Solo para ese caso, al volver de
 * segundo plano se compara con la hora real y se suma el tiempo que faltó.
 */
export function createClock(mono: () => number, wall: () => number) {
  let offset = 0;
  let hidden: { mono: number; wall: number } | null = null;
  return {
    now: () => mono() + offset,
    /** La app pasa a segundo plano. */
    hide() { hidden ??= { mono: mono(), wall: wall() }; },
    /** La app vuelve: recupera el tiempo que el reloj estuvo detenido. */
    show() {
      if (!hidden) return;
      const missing = (wall() - hidden.wall) - (mono() - hidden.mono);
      if (missing > 1000) offset += missing;
      hidden = null;
    },
  };
}
