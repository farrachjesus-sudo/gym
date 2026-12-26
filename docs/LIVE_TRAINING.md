# LIVE TRAINING · VER TÉCNICA

Consulta del video y la técnica durante el entrenamiento, sin tocar el cronómetro.

- **Dónde:** cronómetro (`src/app/cronometro.tsx`) y rutina (`src/app/rutina/[id].tsx`).
- **Video:** solo el publicado en el repositorio oficial (`exercise_videos` y carpeta privada `tecnica`; ver `VIDEOS.md`).
- **Panel:** `src/components/live/`. Abierto, minimizado (el video sigue) o cerrado (el video se libera).
- **Ejercicio activo:** `findExercise` (`src/domain/technique.ts`) busca en la biblioteca el nombre escrito en el
  cronómetro. Si hay duda, no muestra ninguno. En Panel → Cronómetros se ve qué técnica se asocia a cada nombre.

## Independencia

| | Cronómetro | Video |
|---|---|---|
| Estado | `useIntervalTimer` + `timerEngine` | `dockReducer` + reproductor |
| Reloj | monótono (`src/services/clock.ts`) | el del reproductor |
| Se comunican | solo de cronómetro a panel: nombre del ejercicio activo y del siguiente | nunca hacia el cronómetro |

- Android usa `SystemClock.elapsedRealtime` (módulo local `modules/farrach-clock`): no cambia con la hora del
  teléfono y cuenta también mientras duerme. En la web se usa `performance.now`, corregido al volver de segundo plano.
- La hora real solo se usa para recuperar un entrenamiento que el sistema cerró; se recupera en pausa.
- Una prueba automática falla si el código del video importa el cronómetro o al revés.

## Rendimiento

El video solo se pide al tocar VER TÉCNICA (y al cambiar de ejercicio con el panel visible). No hay precarga del
siguiente, para no gastar datos. Empieza sin sonido y sin quitar el foco de audio a los avisos.

## Prueba de aceptación (26 dic 2026, navegador, servidor de pruebas)

Dos cronómetros a la vez, 58 s y 8 fases: uno sin tocar y otro con los 9 escenarios (abrir, pausar, reanudar,
minimizar, cerrar, cambio de ejercicio, siguiente, rondas/descansos y 8,5 s suspendido). Cada cambio de fase ocurrió
a 0,02–0,04 s de lo programado en ambos. El único cambio que cayó durante la suspensión se mostró al volver, en la
fase correcta, y los siguientes siguieron en su hora.

Se repitió con el panel vertical y videos 1080 × 1920 del repositorio oficial: desvío máximo de 0,06 s por fase.

Pendiente: repetirla en un teléfono real y con los videos definitivos.
