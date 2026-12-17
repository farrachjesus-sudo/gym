# FARRACH PERFORMANCE

**STRENGTH · CONTROL · PERFORMANCE** — *TÉCNICA · FORTALEZA · SEGURIDAD*

> "Un coach que te entiende, te cuida y te ayuda a alcanzar tu máximo potencial".

## 📲 Descargar la app (Android)

[![Descargar APK](https://img.shields.io/badge/DESCARGAR%20APP-Android%20APK%20·%2039%20MB-C9A66B?style=for-the-badge&logo=android&logoColor=white&labelColor=080808)](https://github.com/farrachjesus-sudo/gym/raw/main/apk/farrach-performance-1.0.1.apk)

1. Abre este enlace **desde tu teléfono Android** y toca el botón **DESCARGAR APP**.
2. Abre el archivo descargado (`farrach-performance-1.0.1.apk`).
3. Si el teléfono lo pide, permite **instalar apps de origen desconocido**.

Requisitos: Android 7.0 o superior, teléfono de 64 bits. Comentarios y sugerencias: **7008-1490**.
Más detalles en [apk/README.md](apk/README.md).

Aplicación Android (Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router) para administrar el negocio
de entrenamiento personal FARRACH PERFORMANCE: boxeo técnico, fuerza e hipertrofia, preparación física y
entrenamiento funcional.

## Qué incluye

| Área | Funcionalidad |
|---|---|
| **Inscripción** | Pantalla premium "COMIENZA TU ENTRENAMIENTO" · **₡2.000 CRC** · formulario con consentimiento (Ley 8968) |
| **Panel admin (solo el propietario)** | Registrar clientes · activar/suspender · rutinas · ejercicios · cronómetros · sesiones y reservas · asistencia · inscripciones · pagos · mensajes · contenidos · precios |
| **Pagos** | Registro manual (SINPE Móvil, efectivo, transferencia, tarjeta) · confirmación · historial · confirmación de inscripción compartible. **Una inscripción nunca pasa a "pagada" por un botón del cliente**: exige un pago confirmado por el admin que cubra ₡2.000 |
| **Cliente** | Inicio · Mi entrenamiento · Mis rutinas · Calendario/reservas · Mi progreso (cargas, repeticiones, medidas, marcas) · Boxeo · Fuerza · Preparación · Funcional · Mi entrenador (mensajes) · Mi perfil |
| **Grupos reducidos** | Máximo **6** plazas por sesión, aplicado en la regla de negocio (no solo en la interfaz) |
| **Cronómetro** | Circular premium: PREPARADO · 1:00 · CICLO 1 DE 3 · EJERCICIO / SIGUIENTE · INICIAR/PAUSAR/CONTINUAR/REINICIAR/FINALIZAR. Basado en tiempo real: resiste segundo plano, llamadas y cierres de Android |
| **Música** | 3 ambientes originales (Preparación · Entrenamiento · Finalización) generados desde cero · volumen independiente de música y avisos · los avisos bajan la música ("ducking") para oírse claramente |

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
npx eas-cli@latest build --platform android --profile production
```

## Documentación

- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) — estructura, datos, modo local vs. multi-dispositivo.
- [docs/supabase/schema.sql](docs/supabase/schema.sql) — esquema del backend con políticas RLS (propuesta sin probar).
- [docs/MUSICA.md](docs/MUSICA.md) — identidad musical, brief de producción e integración de pistas propias.
- [docs/PAGOS.md](docs/PAGOS.md) — flujo de pagos y futuras pasarelas en Costa Rica.
- [docs/SEGURIDAD.md](docs/SEGURIDAD.md) — modelo de seguridad y privacidad (Ley 8968).
- [docs/PLAY_STORE.md](docs/PLAY_STORE.md) — compilación con EAS, paso a paso en Play Console y lista de comprobación.
- [store/FICHA.md](store/FICHA.md) — textos, ícono, gráfico y capturas para la ficha de Google Play.
- [docs/PRIVACIDAD.md](docs/PRIVACIDAD.md) — política de privacidad y eliminación de datos.
- [assets/images/README.md](assets/images/README.md) — fotografías con licencia.

## Importante: modo actual de datos

Esta versión guarda los datos **en el dispositivo** (funciona sin conexión). Es ideal para que el entrenador
gestione todo desde su teléfono o una tableta del gimnasio. **Para que cada cliente use la app en su propio
teléfono se necesita el backend** descrito en `docs/ARQUITECTURA.md` (esquema y políticas en
`docs/supabase/schema.sql`); las pantallas no cambian porque toda la app pasa por `src/data/api.ts`.
