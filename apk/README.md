# APK de FARRACH PERFORMANCE

## `farrach-coach-1.3.0.apk` — app del entrenador

**FARRACH COACH** es el panel del administrador: clientes, inscripciones, pagos, rutinas, ejercicios,
cronómetros, sesiones, asistencia, mensajes, contenidos y precios. No deja ingresar a clientes.

- **Modo local:** los datos se guardan en el propio teléfono. Al desinstalar la app se borran.
- **Actualización:** usa el mismo paquete que la app anterior (`farrach-performance-1.0.1.apk`). Instalarla
  encima conserva todo lo que ya guardaste.

## App de clientes

**FARRACH PERFORMANCE** para clientes se publica cuando el servidor en línea esté conectado
([docs/BACKEND.md](../docs/BACKEND.md)). Sin servidor, lo que hiciera un cliente en su teléfono nunca
llegaría a tu panel, así que esa versión muestra un aviso en lugar de funcionar a medias.

## Para todos los APK

- **Requisitos:** Android 7.0 o superior, procesador de 64 bits (arm64, la gran mayoría de los teléfonos actuales).
- **Instalación:** descarga el archivo en el teléfono, ábrelo y permite "instalar apps de origen desconocido" si el sistema lo pide.
- **Firma:** están firmados con la clave de depuración. Sirven para pruebas e instalación directa, **no para Google Play**.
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
