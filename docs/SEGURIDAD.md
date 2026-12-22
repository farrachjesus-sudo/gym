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

## Modo en línea

Con varios teléfonos, la seguridad se aplica **en el servidor**: el teléfono de un cliente no es de
confianza. La migración de `supabase/migrations/` aplica las mismas reglas que `src/data/local.ts` con
políticas de acceso por fila (RLS), *triggers* y funciones que verifican el rol de quien llama: único admin,
máximo 6 plazas por grupo (con bloqueo de fila para las reservas simultáneas), inscripción pagada solo con
pagos confirmados y cada cliente limitado a sus propios datos. `tests/backend/backend.e2e.ts` lo comprueba
contra un Supabase real (local).

- **Sin registro libre.** El servidor rechaza cualquier alta sin código de instalación (admin, un solo uso)
  o de activación (cliente, 14 días, ligado a su correo). Los códigos se guardan solo como hash SHA-256.
- **Contraseñas** gestionadas por Supabase Auth (bcrypt). Mínimo 10 caracteres con letras y números.
- **Sesión**: el token se guarda en el almacenamiento privado de la app (no accesible para otras apps);
  al suspender una cuenta, el servidor deja de servirle datos y la app cierra la sesión.
- **Claves**: la app solo lleva la clave *anon*, pública por diseño. La clave `service_role` nunca debe
  estar en la app ni en el repositorio.
- **Tráfico** cifrado con HTTPS.

## Privacidad (Ley N.º 8968 de Costa Rica)

- El formulario de inscripción pide **consentimiento explícito** antes de guardar información de salud o
  personal. Sin consentimiento, ese campo no se guarda.
- Se guarda la fecha del consentimiento.
- **Pendiente antes de publicar:**
  - Una política de privacidad publicada en una URL.
  - Un procedimiento para atender las solicitudes de acceso, rectificación y eliminación.
  - Un botón de **eliminar cuenta** (Google Play lo exige a las apps que crean cuentas; ver `PLAY_STORE.md`).


## Firma de las apps (diciembre 2026)

- Los APK se firman con la **clave propia de FARRACH PERFORMANCE** (`farrach-release.keystore`, RSA 4096),
  nunca con la clave de depuración pública de Android. Con la pública, cualquiera podría crear una
  "actualización" falsa que se instalara encima de la app.
- La clave **no está en el repositorio**. La guarda el dueño de la marca. El plugin
  `plugins/withReleaseSigning.js` la lee al compilar (`FARRACH_KEYSTORE`, `FARRACH_KEYSTORE_PASSWORD`,
  `FARRACH_KEY_ALIAS`); sin ella, el APK sale sin firmar y no se puede instalar.
- Huella SHA-256 del certificado: `B1:81:BB:F4:B8:0F:70:00:78:6A:82:F4:04:A8:D3:6C:74:DE:A2:7C:17:42:3F:89:98:C3:21:71:30:B7:2D:13`.
- Las apps firmadas antes con la clave de depuración (1.5.x o anteriores) hay que **desinstalarlas** una vez
  antes de instalar la 1.6.0: Android no deja actualizar una app firmada con otra clave.

## Pruebas de ataque contra el servidor en línea

Comprobado contra el servidor real con la clave pública de la app, sin sesión:
registrarse sin código o hacerse administrador → rechazado; leer perfiles, inscripciones, pagos, mensajes,
entrenamientos, medidas, reservas, preferencias, rutinas o ejercicios → sin permiso; cambiar el enlace de
pago, confirmar inscripciones o registrar pagos → sin permiso; subir archivos a la carpeta de música →
rechazado por RLS; claves antiguas (JWT y publishable anterior) → desactivadas (401).
