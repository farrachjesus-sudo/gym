# Arquitectura

```
src/
  app/                 Rutas (Expo Router). Cada archivo es una pantalla.
    (client)/          Pestañas del cliente: inicio, entrenamiento, calendario, progreso, perfil
    admin/             Panel administrativo (protegido por rol)
    cronometro.tsx     Cronómetro (cliente y admin)
  components/          UI de marca (ui.tsx, brand.tsx), cronómetro circular, reproductor, pagos
  context/             Sesión y preferencias
  data/
    store.ts           Persistencia local (AsyncStorage)
    api.ts             ÚNICA puerta de lectura/escritura: autenticación + autorización por rol
    seed.ts            Biblioteca técnica de ejercicios, cronómetros y rutinas plantilla
  domain/              Lógica pura y probada: modelos, reglas, cronómetro, dinero (CRC), criptografía
  hooks/useIntervalTimer.ts  Cronómetro fiable + audio + Android (AppState, keep-awake)
  services/audio/      Motor de audio de dos canales (música / avisos)
tests/                 node:test (npm test)
scripts/               Generadores de audio e íconos
```

## Principios

1. **Reglas en el dominio, no en la interfaz.** Límite de 6 plazas, transición de inscripción a "pagada",
   validaciones, etc. viven en `src/domain/rules.ts` y tienen pruebas.
2. **Toda operación pasa por `api.ts`**, que verifica quién la ejecuta (`requireAdmin`, `requireClient`) y
   filtra lecturas (`scoped.*`) para que cada cliente vea solo sus datos.
3. **Funciones asíncronas** en `api.ts` para poder cambiar el almacenamiento local por un backend remoto.

## Dos apps: clientes y entrenador

`app.config.ts` y `src/data/variant.ts` generan dos apps desde el mismo código, según
`EXPO_PUBLIC_APP_VARIANT` (fijada en cada perfil de `eas.json`):

| | FARRACH PERFORMANCE (`cliente`) | FARRACH COACH (`entrenador`) |
|---|---|---|
| Paquete Android | `com.farrachperformance.cliente` | `com.farrachperformance.app` (el original: conserva los datos al actualizar) |
| Pantallas | Bienvenida, inscripción, activación y área del cliente | Configuración inicial, ingreso y panel |
| Quién puede ingresar | Solo clientes | Solo el administrador |
| Sin servidor | Muestra un aviso: no funciona en modo local | Funciona en modo local |

El rol se comprueba al ingresar y al reanudar la sesión (`AuthContext`); el servidor sigue aplicando sus
propias reglas igual en las dos apps. Sin variable se compila la app completa de antes.

## Modo local vs. en línea

| | Local | En línea (Supabase) |
|---|---|---|
| Se activa | Sin variables `EXPO_PUBLIC_SUPABASE_*` | Con `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` al compilar |
| Datos | AsyncStorage en el teléfono | Postgres en Supabase; el teléfono guarda solo la sesión |
| Uso | El entrenador gestiona todo en su dispositivo | Cada cliente en su propio teléfono |
| Autorización | `src/data/local.ts` en el dispositivo | **RLS, triggers y funciones en el servidor** |
| Sincronización | — | Tiempo real (`postgres_changes`), al volver a la app y cada 60 s |

Las pantallas no saben en qué modo están: todas llaman a `src/data/api.ts`, que elige la implementación
(`local.ts` o `remote.ts`) y expone las mismas funciones. En modo en línea, `remote.ts` llena el mismo
almacén en memoria que leen las pantallas (`useDb()`) con lo que el servidor permite ver a cada usuario,
sin guardarlo en disco.

- `src/data/common.ts`: tipos y utilidades compartidas por los dos modos.
- `src/data/backend.ts`: cliente Supabase (sesión en el almacenamiento privado de la app).
- `supabase/migrations/`: tablas, políticas y funciones del servidor.
- Las operaciones sensibles (confirmar pagos, confirmar inscripciones, códigos de activación y de
  restablecimiento, reservas con límite de plazas, eliminar cuentas) son funciones `security definer` que
  comprueban el rol de quien llama. No hacen falta Edge Functions.

Configuración paso a paso: [BACKEND.md](BACKEND.md).
