# APK de FARRACH PERFORMANCE

## `farrach-coach.apk` — app del entrenador

**FARRACH COACH** es el panel del administrador: clientes, inscripciones, pagos, rutinas, ejercicios,
música, ranking del mes, cronómetros, sesiones, asistencia, mensajes, contenidos y precios. No deja ingresar a clientes.

## `farrach-performance-cliente.apk` — app de los clientes

**FARRACH PERFORMANCE** para clientes: inscripción y pago, activación de cuenta, rutinas, ejercicios,
cronómetro con música, reservas, progreso, ranking del mes y mensajes con el entrenador. No tiene panel.

## Las dos apps están en línea

- Usan el mismo servidor Supabase (`eas.json`), así que todo lo que hace un cliente llega a tu panel.
- **Antes de usarlas**, ejecuta las 4 migraciones de `supabase/migrations/` en el SQL Editor de Supabase
  (ver `docs/BACKEND.md`). La primera vez, FARRACH COACH pide el **código de instalación** que aparece al
  ejecutar la primera migración.
- **Si tenías FARRACH COACH 1.4.0 o anterior (modo local):** la 1.5.3 se instala encima, pero pasa a leer los
  datos del servidor. Lo que guardaste solo en el teléfono no se sube solo; si lo necesitas, exporta antes una
  copia de seguridad desde Ajustes.

## Códigos QR para descargar

En `apk/qr/` (enlaces fijos: siguen funcionando con cada actualización):
- `clientes-cartel.png`: cartel para imprimir (A4) con el QR de la app de clientes.
- `clientes-compartir.png`: imagen para redes sociales o WhatsApp con el QR de la app de clientes.
- `admin-coach.png`: QR de FARRACH COACH, solo para el entrenador.
- `qr-clientes.png` y `qr-admin.png`: los códigos solos.
- `clientes-iphone-cartel.png`, `clientes-iphone-compartir.png` y `qr-clientes-iphone.png`: la app de clientes para iPhone
  (https://farrachjesus-sudo.github.io/gym/, se abre en Safari y se agrega a la pantalla de inicio).

Se regeneran con `python3 scripts/generate-qr.py` y `python3 scripts/generate-qr-iphone.py`.

## Para todos los APK

- **Requisitos:** Android 7.0 o superior, cualquier procesador (32 y 64 bits).
- **Instalación:** descarga el archivo en el teléfono, ábrelo y permite "instalar apps de origen desconocido" si el sistema lo pide.
- **Firma:** desde la 1.6.0 se firman con la clave propia de la marca (ver `docs/SEGURIDAD.md`). Si tenías instalada una versión anterior, desinstálala una vez antes de instalar la nueva.
  Para la tienda se genera un `.aab` firmado con EAS (ver `docs/PLAY_STORE.md`).

## Volver a compilar

Con EAS (recomendado):

```bash
npx eas-cli@latest build --platform android --profile entrenador-apk
```

En local, la variante se elige con `EXPO_PUBLIC_APP_VARIANT` (`entrenador` o `cliente`) en los dos pasos:

```bash
EXPO_PUBLIC_APP_VARIANT=entrenador npx expo prebuild --platform android --clean
```

```bash
cd android && EXPO_PUBLIC_APP_VARIANT=entrenador ./gradlew assembleRelease
```

El resultado queda en `android/app/build/outputs/apk/release/app-release.apk`.
