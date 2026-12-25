# Publicación en Google Play

## Configuración ya incluida

- **Dos apps** desde el mismo código (`app.config.ts`): a Google Play va la **app de clientes**
  (*FARRACH PERFORMANCE*, paquete `com.farrachperformance.cliente`). La **app del entrenador**
  (*FARRACH COACH*, paquete `com.farrachperformance.coach`) es solo para ti: se instala con su APK y no hace
  falta publicarla.
- `app.json`: `version` 2.1.0, `versionCode` 19,
  tema oscuro, íconos adaptativos (`npm run icons`), splash negro, sin permiso de micrófono y sin copias
  de seguridad automáticas. Se bloquean los permisos que la app no usa (almacenamiento, superposición,
  servicio en primer plano, micrófono) y la música se detiene al salir de la app.
- `eas.json`: perfiles `cliente-apk` y `entrenador-apk` (APK para instalar directamente) y `cliente-play` (AAB para Play).

> Revisa el nombre del paquete antes de la primera subida: **no se puede cambiar después**.

## Compilar

```bash
npm install
```

```bash
npx eas-cli@latest login
```

APK para instalar directamente en un teléfono (clientes o entrenador):

```bash
npx eas-cli@latest build --platform android --profile cliente-apk
```

```bash
npx eas-cli@latest build --platform android --profile entrenador-apk
```

Paquete para Google Play (`.aab`, firmado por EAS):

```bash
npx eas-cli@latest build --platform android --profile cliente-play
```

Subida a Play Console (después de crear la app allí y configurar la cuenta de servicio):

```bash
npx eas-cli@latest submit --platform android --profile cliente-play
```

## Paso a paso en Play Console

1. **Cuenta de desarrollador**: crea la cuenta en https://play.google.com/console (pago único de USD 25 y verificación de identidad). Tiene que ser tuya: nadie puede hacerlo por ti.
2. **Crear app**: nombre `FARRACH PERFORMANCE`, idioma español (Latinoamérica), App, Gratis.
3. **Ficha de Play Store**: copia los textos y sube los recursos de [`store/FICHA.md`](../store/FICHA.md) (ícono, gráfico 1024×500 y capturas en `store/`).
4. **Contenido de la app** (panel de la izquierda):
   - Política de privacidad: `https://github.com/farrachjesus-sudo/gym/blob/main/docs/PRIVACIDAD.md`
   - Eliminación de cuenta: la misma URL (sección de eliminación) y la opción dentro de la app.
   - Anuncios: no. Acceso a la app: indica que se requiere cuenta y entrega a Google un usuario de prueba (cliente activo) con su contraseña.
   - Seguridad de los datos, clasificación de contenido y público objetivo: respuestas sugeridas en `store/FICHA.md`.
5. **Compilar el AAB firmado** en tu computadora (con Node 20 o superior):

   ```bash
   npx eas-cli@latest build --platform android --profile cliente-play
   ```

   La primera vez, EAS crea y guarda la clave de subida. Deja activada la **Firma de apps de Play** cuando Play Console lo pregunte.
6. **Prueba interna**: en *Pruebas → Prueba interna*, crea una versión y sube el `.aab`. Agrega tu correo como tester e instala desde el enlace.
7. **Prueba cerrada**: las cuentas personales creadas desde noviembre de 2023 deben hacer una prueba cerrada (actualmente, al menos 12 testers durante 14 días seguidos) antes de pedir acceso a producción. Revisa el requisito vigente en Play Console.
8. **Producción**: pide acceso a producción, elige Costa Rica como país y envía a revisión. La revisión de Google suele tardar de unos días a una semana.

## Antes de publicar: lista de comprobación

- [ ] **Servidor en línea conectado** si los clientes van a instalar la app en sus teléfonos: proyecto Supabase creado, migración ejecutada y las dos variables `EXPO_PUBLIC_SUPABASE_*` en `eas.json` (ver `BACKEND.md`). Sin él, cada teléfono guarda sus propios datos: una inscripción hecha en el teléfono de un cliente **no llega al tuyo**. Comprueba en Ajustes que la app dice *Modo en línea*.
- [ ] **Seguridad de los datos** en Play Console actualizada para el modo en línea (tabla en `store/FICHA.md`).
- [x] **Eliminar cuenta** dentro de la app (cliente: Perfil; administrador: Ajustes; el administrador también puede eliminar a un cliente).
- [x] **Política de privacidad** en `docs/PRIVACIDAD.md`, visible en la app. Revisa sus compromisos (plazo de 5 días hábiles, menores de edad) antes de publicar.
- [ ] Formulario **Seguridad de los datos** (ver `store/FICHA.md`).
- [ ] **Fotografías** propias o con licencia comercial (ver `assets/images/README.md`).
- [ ] **Música** final con contrato de licencia (ver `MUSICA.md`).
- [ ] Probar en un teléfono real: llamadas durante el cronómetro, pantalla apagada, cambio de app, volumen.
- [x] Ficha: capturas, ícono de 512 px, gráfico de 1024×500, descripción corta y completa (`store/`).
- [ ] Clasificación de contenido y país de distribución (Costa Rica).

## Versiones siguientes

Para cada nueva versión, incrementa `version` (visible) y `android.versionCode` (entero) en `app.json`.
