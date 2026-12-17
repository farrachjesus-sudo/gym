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

## Modo local (actual) vs. multi-dispositivo

| | Local (actual) | Multi-dispositivo (siguiente paso) |
|---|---|---|
| Datos | AsyncStorage en el teléfono | Base de datos en la nube |
| Uso | El entrenador gestiona todo en su dispositivo | Cada cliente en su propio teléfono |
| Autorización | `api.ts` en el dispositivo | **Políticas RLS en el servidor** (obligatorio: el cliente nunca es de confianza) |

Para el modo multi-dispositivo se propone **Supabase** (Postgres + Auth + RLS). `docs/supabase/schema.sql`
contiene las tablas y políticas equivalentes a las reglas de `api.ts`. Pasos:

1. Crear el proyecto Supabase y ejecutar `schema.sql`.
2. Crear el usuario administrador y marcarlo con `role = 'admin'` en `profiles` (una sola vez, desde el panel SQL).
3. Implementar `src/data/remote.ts` con las mismas funciones de `api.ts` usando `@supabase/supabase-js`
   (sesión guardada con `expo-secure-store`).
4. Mover la confirmación de pagos y la activación de cuentas a **Edge Functions** (se ejecutan con
   privilegios de servidor y verifican que quien llama es el admin).

Mientras no exista el backend, no se debe distribuir la app a clientes como si tuviera sincronización.
