# FARRACH PERFORMANCE

**STRENGTH · CONTROL · PERFORMANCE** — *TÉCNICA · FORTALEZA · SEGURIDAD*

> "Un coach que te entiende, te cuida y te ayuda a alcanzar tu máximo potencial".

## 📲 Descargar las apps (Android)

Son **dos apps**, desde el mismo código:

| App | Para quién | Descarga |
|---|---|---|
| **FARRACH COACH** | El entrenador: panel, clientes, rutinas, pagos, sesiones y mensajes | [![Descargar FARRACH COACH](https://img.shields.io/badge/DESCARGAR-FARRACH%20COACH-C9A66B?style=for-the-badge&logo=android&logoColor=white&labelColor=080808)](https://github.com/farrachjesus-sudo/gym/raw/main/apk/farrach-coach.apk) |
| **FARRACH PERFORMANCE** | Los clientes: inscripción, entrenamiento, reservas, progreso y mensajes | [![Descargar FARRACH PERFORMANCE](https://img.shields.io/badge/DESCARGAR-FARRACH%20PERFORMANCE-C9A66B?style=for-the-badge&logo=android&logoColor=white&labelColor=080808)](https://github.com/farrachjesus-sudo/gym/raw/main/apk/farrach-performance-cliente.apk) |
| **FARRACH PERFORMANCE en iPhone** | Los clientes con iPhone: se abre en Safari y se agrega a la pantalla de inicio | https://farrachperformance.expo.app/ |

1. Abre este enlace **desde tu teléfono Android** y toca el botón de descarga.
2. Abre el archivo descargado.
3. Si el teléfono lo pide, permite **instalar apps de origen desconocido**.

Requisitos: Android 7.0 o superior, teléfono de 64 bits.
Más detalles en [apk/README.md](apk/README.md).

Aplicación Android (Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router) para administrar el negocio
de entrenamiento personal FARRACH PERFORMANCE: boxeo técnico, fuerza e hipertrofia, preparación física y
entrenamiento funcional.

## Qué incluye

| Área | Funcionalidad |
|---|---|
| **Inscripción** | Pantalla premium "COMIENZA TU ENTRENAMIENTO" · **₡2.500 CRC al mes** · formulario con consentimiento (Ley 8968) |
| **Panel admin (solo el propietario)** | Registrar clientes · activar/suspender · rutinas · ejercicios · cronómetros · **ranking del mes** · **música de la app (subir tus pistas o enlaces, activar/desactivar)** · sesiones y reservas · asistencia · inscripciones · pagos · mensajes · contenidos · precios |
| **Pagos** | **SINPE Móvil 7192-2679**: el cliente ve el número, el monto y su referencia con botones para copiarlos · **tarjeta** opcional con el enlace de tu proveedor (la app nunca ve datos de tarjetas) · registro manual (tarjeta, efectivo, transferencia, SINPE Móvil) · confirmación · historial · confirmación de inscripción compartible. **Una inscripción nunca pasa a "pagada" por un botón del cliente**: exige un pago confirmado por el admin que cubra ₡2.500 |
| **Ejercicios** | Biblioteca de **84 ejercicios** con instrucciones y seguridad: boxeo, piernas, brazos, tren superior e inferior, y trabajo con mancuernas, barra, kettlebell, saco de arena, balón medicinal, bandas y cuerdas de batalla. El entrenador crea, edita y elimina los suyos |
| **Registro propio** | El cliente crea su cuenta con **nombre completo, usuario único, correo y contraseña** (Android y iPhone). Queda pendiente y **entra al pagar** la inscripción: con tarjeta o PayPal se activa sola; por SINPE, al confirmarla el entrenador |
| **Asistente** | Chat del cliente que le dice si ya se recibió su pago (según el servidor), cuánto, por qué medio y cuándo, y le da su **código de acceso** al confirmarse. Con **«Ya pagué»** el cliente avisa (con su comprobante) y el aviso llega a tu panel: el asistente solo da el código cuando tú confirmas el pago |
| **Pagos por revisar** | En el panel: los clientes registrados que esperan confirmación; un toque confirma su SINPE y su cuenta se activa al instante |
| **Ranking del mes** | Podio de 1.º, 2.º y 3.er lugar de cada mes por esfuerzo (asistencias, días entrenados, series y medidas) · tabla completa y cuántos clientes tienes · anuncio del podio · **todos los clientes ven el podio** (1.º, 2.º y 3.er lugar con nombre e inicial y lo logrado) y su propio lugar |
| **Cliente** | Inicio · Mi entrenamiento · Mis rutinas · Calendario/reservas · Mi progreso (cargas, repeticiones, medidas, marcas) · Boxeo · Fuerza · Preparación · Funcional · Mi entrenador (mensajes) · Mi perfil |
| **Grupos reducidos** | Máximo **6** plazas por sesión, aplicado en la regla de negocio (no solo en la interfaz) |
| **Cronómetro** | Circular premium: PREPARADO · 1:00 · CICLO 1 DE 3 · EJERCICIO / SIGUIENTE · INICIAR/PAUSAR/CONTINUAR/REINICIAR/FINALIZAR. Basado en tiempo real: resiste segundo plano, llamadas y cierres de Android |
| **Videos** | Tutorial en video dentro de cada app · videos oficiales de técnica, propios, con revisión y aprobación |
| **Música** | El entrenador elige desde su panel la pista de cada ambiente (archivo propio o enlace) o la desactiva · 3 ambientes originales (Preparación · Entrenamiento · Finalización) generados desde cero · volumen independiente de música y avisos · los avisos bajan la música ("ducking") para oírse claramente |

## Puesta en marcha

```bash
npm install
```

```bash
npx expo start
```

Al abrir la app por primera vez aparece **Configuración inicial**: crea ahí la cuenta del administrador principal
(única; la pantalla desaparece después).

### Comandos

```bash
npm test            # pruebas de reglas de negocio, cronómetro y criptografía
npm run typecheck   # TypeScript
npm run audio       # regenera la música y avisos originales (assets/audio)
npm run icons       # regenera los íconos a partir del monograma
```

### Compilar para Android / Google Play

Ver [docs/PLAY_STORE.md](docs/PLAY_STORE.md). Resumen:


```bash
npx eas-cli@latest build --platform android --profile cliente-play
```

## Documentación

- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) — estructura, datos, modo local vs. en línea.
- [docs/BACKEND.md](docs/BACKEND.md) — servidor en línea (Supabase): crear el proyecto, conectar la app y flujo de clientes.
- [docs/MUSICA.md](docs/MUSICA.md) — identidad musical, brief de producción e integración de pistas propias.
- [docs/PAGOS.md](docs/PAGOS.md) — cobro con tarjeta (enlace de pago), flujo de pagos y futuras pasarelas en Costa Rica.
- [docs/VIDEOS.md](docs/VIDEOS.md) — videos tutoriales incluidos y guía para grabar los videos de ejercicios.
- [docs/SEGURIDAD.md](docs/SEGURIDAD.md) — modelo de seguridad y privacidad (Ley 8968).
- [docs/PLAY_STORE.md](docs/PLAY_STORE.md) — compilación con EAS, paso a paso en Play Console y lista de comprobación.
- [store/FICHA.md](store/FICHA.md) — textos, ícono, gráfico y capturas para la ficha de Google Play.
- [docs/PRIVACIDAD.md](docs/PRIVACIDAD.md) — política de privacidad y eliminación de datos.
- [assets/images/README.md](assets/images/README.md) — fotografías con licencia.

## Modos de datos

- **Local** (sin configurar nada): los datos se guardan **en el dispositivo** y la app funciona sin
  conexión. Ideal para que el entrenador gestione todo desde su teléfono o una tableta del gimnasio.
- **En línea**: con un proyecto Supabase gratuito, **cada cliente usa la app en su propio teléfono** y todo
  se sincroniza con tu panel. Las reglas (único admin, ₡2.500 confirmados, 6 plazas, cada cliente solo sus
  datos) las aplica el servidor. Pasos en [docs/BACKEND.md](docs/BACKEND.md).

Los dos APK publicados en `apk/` (1.5.3) están conectados **en línea** al servidor Supabase del proyecto
(`eas.json`). Antes de usarlos hay que ejecutar las migraciones (ver [docs/BACKEND.md](docs/BACKEND.md)).


## App web para iPhone

`https://farrachperformance.expo.app/` es la app de clientes para iPhone (y cualquier navegador). En Safari:
**Compartir → Agregar a inicio**, y queda con el ícono de FARRACH, a pantalla completa. Usa el mismo servidor.
Se publica en **EAS Hosting** (plan gratis de Expo, proyecto `@jesusgonz/farrach-performance`):

```bash
EXPO_PUBLIC_APP_VARIANT=cliente EXPO_PUBLIC_SUPABASE_URL=… EXPO_PUBLIC_SUPABASE_ANON_KEY=… npx expo export --platform web --output-dir dist-web
python3 scripts/build-pwa.py dist-web /
```

Luego, en una carpeta aparte con `web/app.json`, un `package.json` y la exportación en `dist/`: `eas deploy --prod --export-dir dist`.

La dirección anterior (`https://farrachjesus-sudo.github.io/gym/`, rama `gh-pages`) sigue activa para quien ya la instaló: hay que
publicar cada versión en las dos. Se genera igual, con `EXPO_BASE_URL=/gym` y `build-pwa.py dist-web /gym`.
