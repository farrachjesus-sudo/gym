# Racha y notificaciones del cliente

## Racha
- Suma 1 por cada **día** con un entrenamiento completado o una sesión con asistencia (hora de Costa Rica).
- Descansar hasta **2 días seguidos** no la rompe (`REST_DAYS` en `src/domain/streak.ts`): exigir entrenar todos los días
  favorecería las lesiones. Al tercer día sin entrenar vuelve a 0; la mejor racha se conserva.
- Metas que se celebran: 3, 7, 14, 30, 50, 100, 200 y 365 días.
- Se calcula con los datos que ya existen: no necesita cambios en el servidor.

## Avisos en Android
| Aviso | Cuándo |
|---|---|
| Racha a punto de romperse | El último día, a las 5:00 p. m. |
| Sesión reservada | 2 horas antes |
| Mensualidad | 2 días antes, 9:00 a. m. |
| Mensaje, respuesta de fisioterapia, rutina nueva, pago confirmado, novedad | Al instante con la app abierta; con la app cerrada, cuando Android permite revisar (15 minutos o más) |

En la web (iPhone) no hay avisos con la app cerrada: todo queda en la **campana** de Inicio.
Los de fisioterapia nunca muestran el contenido del mensaje.
