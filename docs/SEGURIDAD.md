# Seguridad y privacidad

## Roles

- **Un único administrador principal.** La configuración inicial solo existe mientras no hay admin;
  `setupAdmin` rechaza crear un segundo.
- **Clientes:** solo pueden acceder a sus propios datos. Las pantallas de `/admin` están protegidas con
  `RequireRole`, y además cada operación de `src/data/api.ts` vuelve a comprobar el rol en la base de datos
  (`requireAdmin` / `requireClient`). La lectura se filtra con `scoped.*`.
- Si el admin suspende una cuenta, el cliente pierde la sesión de inmediato y no puede volver a entrar.

## Contraseñas y sesión

- PBKDF2-HMAC-SHA256 con sal aleatoria de 16 bytes (`src/domain/crypto.ts`, verificado contra `node:crypto`).
- Mínimo 10 caracteres con letras y números. Comparación en tiempo constante.
- 5 intentos fallidos bloquean la cuenta 15 minutos. El mensaje de error no revela si el correo existe.
- Las cuentas de cliente nacen con una contraseña temporal aleatoria que hay que cambiar en el primer ingreso.
- La sesión dura 30 días y se invalida si la cuenta se suspende.

## Datos en el dispositivo (modo actual)

- Se guardan en AsyncStorage, en el almacenamiento privado de la app. **No están cifrados**: en un
  teléfono con root o con depuración se podrían leer. Protege el dispositivo con bloqueo de pantalla.
- `android.allowBackup = false`: los datos no se copian a las copias de seguridad de Google.
- Se bloquea el permiso de micrófono (`RECORD_AUDIO`), porque la app no lo necesita.
- La copia de seguridad (Ajustes → Exportar) contiene datos personales: compártela solo con destinos privados.

## Modo multi-dispositivo

Con varios teléfonos, la seguridad **debe** aplicarse en el servidor: el teléfono de un cliente no es de
confianza. `docs/supabase/schema.sql` replica en el servidor las reglas de `src/data/api.ts` con políticas
de acceso por fila (RLS) y *triggers*: único admin, máximo 6 plazas por grupo (con bloqueo de fila para las
reservas simultáneas), inscripción pagada solo con pagos confirmados y cada cliente limitado a sus propios
datos. Es una propuesta que aún no se ha probado contra un proyecto Supabase real. Además:

- Guardar la sesión con `expo-secure-store` (cifrado por el sistema).
- Hacer la confirmación de pagos y la activación de cuentas en Edge Functions.

## Privacidad (Ley N.º 8968 de Costa Rica)

- El formulario de inscripción pide **consentimiento explícito** antes de guardar información de salud o
  personal. Sin consentimiento, ese campo no se guarda.
- Se guarda la fecha del consentimiento.
- **Pendiente antes de publicar:**
  - Una política de privacidad publicada en una URL.
  - Un procedimiento para atender las solicitudes de acceso, rectificación y eliminación.
  - Un botón de **eliminar cuenta** (Google Play lo exige a las apps que crean cuentas; ver `PLAY_STORE.md`).
