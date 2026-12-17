# APK de FARRACH PERFORMANCE

`farrach-performance-1.0.0.apk`: versión 1.0.0 para instalar directamente en teléfonos Android.

- **Requisitos:** Android 7.0 o superior, procesador de 64 bits (arm64, la gran mayoría de los teléfonos actuales).
- **Instalación:** descarga el archivo en el teléfono, ábrelo y permite "instalar apps de origen desconocido" si el sistema lo pide.
- **Firma:** está firmado con la clave de depuración. Sirve para pruebas e instalación directa, **no para Google Play**.
  Para la tienda se genera un `.aab` firmado con EAS (ver `docs/PLAY_STORE.md`).
- **Datos:** se guardan en el propio teléfono. Al desinstalar la app se borran.

## Volver a compilar

```bash
npx expo prebuild --platform android
```

```bash
cd android && ./gradlew assembleRelease
```

El resultado queda en `android/app/build/outputs/apk/release/app-release.apk`.
