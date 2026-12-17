# Publicación en Google Play

## Configuración ya incluida

- `app.json`: nombre **FARRACH PERFORMANCE**, paquete `com.farrachperformance.app`, `versionCode` 1,
  tema oscuro, íconos adaptativos (`npm run icons`), splash negro, sin permiso de micrófono y sin copias
  de seguridad automáticas.
- `eas.json`: perfiles `development`, `preview` (APK para probar) y `production` (AAB para Play).

> Revisa el nombre del paquete antes de la primera subida: **no se puede cambiar después**.

## Compilar

```bash
npm install
```

```bash
npx eas-cli@latest login
```

APK de prueba, para instalar directamente en un teléfono:

```bash
npx eas-cli@latest build --platform android --profile preview
```

Paquete para Google Play (`.aab`, firmado por EAS):

```bash
npx eas-cli@latest build --platform android --profile production
```

Subida a Play Console (después de crear la app allí y configurar la cuenta de servicio):

```bash
npx eas-cli@latest submit --platform android --profile production
```

## Antes de publicar: lista de comprobación

- [ ] **Backend multi-dispositivo** si los clientes van a instalar la app en sus teléfonos (ver `ARQUITECTURA.md`).
- [ ] **Eliminar cuenta** dentro de la app y mediante un enlace web (requisito de Google Play para las apps que crean cuentas). Aún no está implementado.
- [ ] **Política de privacidad** publicada en una URL e indicada en Play Console.
- [ ] Formulario **Seguridad de los datos**: declarar nombre, correo, teléfono, información de salud opcional y datos de actividad física, con su finalidad.
- [ ] **Fotografías** propias o con licencia comercial (ver `assets/images/README.md`).
- [ ] **Música** final con contrato de licencia (ver `MUSICA.md`).
- [ ] Prueba cerrada en Play Console. Las cuentas personales nuevas deben cumplir el requisito de prueba con testers que Google indique en ese momento.
- [ ] Probar en un teléfono real: llamadas durante el cronómetro, pantalla apagada, cambio de app, volumen.
- [ ] Ficha: capturas (mínimo 2), ícono de 512 px (`assets/icon.png` redimensionado), gráfico de 1024×500, descripción corta y completa.
- [ ] Clasificación de contenido y país de distribución (Costa Rica).

## Versiones siguientes

Para cada nueva versión, incrementa `version` (visible) y `android.versionCode` (entero) en `app.json`.
