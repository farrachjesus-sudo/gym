# Identidad musical · FARRACH PERFORMANCE

La música transmite **disciplina, preparación, concentración, fuerza, superación y victoria personal**.
Está inspirada en la *energía* de las películas deportivas, sin copiar bandas sonoras, melodías ni grabaciones
protegidas.

## Estado actual

`scripts/generate-audio.mjs` sintetiza desde cero (sin muestras de terceros) tres bucles y cuatro avisos.
Todo el material (ritmos, progresiones, motivos) está compuesto en ese archivo, por lo que es propiedad del
proyecto y se puede distribuir comercialmente. Son **maquetas funcionales**: para la versión final se
recomienda que un productor las sustituya siguiendo este brief.

```bash
npm run audio
```

| Archivo | Ambiente | Tempo | Duración del bucle |
|---|---|---|---|
| `assets/audio/music_preparacion.wav` | Preparación | 84 BPM | 8 compases (~23 s) |
| `assets/audio/music_entrenamiento.wav` | Entrenamiento | 92 BPM | 8 compases (~21 s) |
| `assets/audio/music_finalizacion.wav` | Finalización | 76 BPM | 8 compases (~25 s) |
| `assets/audio/fx_countdown.wav` | Cuenta regresiva 3-2-1 | — | 0,2 s |
| `assets/audio/fx_round_start.wav` | Empieza el asalto: 1 golpe de campana de ring | — | 3 s |
| `assets/audio/fx_rest.wav` | Termina el asalto: 3 golpes de campana de ring | — | 3 s |
| `assets/audio/fx_finish.wav` | Fin del entrenamiento: 2 series de 3 golpes | — | 5 s |

## Brief de producción

**Estilo general:** hip-hop instrumental cinematográfico, con percusión deportiva potente, baterías
contundentes, bajos profundos, elementos orquestales épicos (metales y cuerdas energéticas) y transiciones intensas.

### 1. MODO PREPARACIÓN: tensión progresiva
- 80–90 BPM, tonalidad menor (referencia actual: Re menor, Dm–B♭–Gm–A).
- Comienza con un pad de cuerdas y un latido ("lub-dub") en el bombo. Los timbales entran en el compás 3.
- Un ostinato de cuerdas cortas a corcheas entra a mitad del bucle; un *riser* final conduce al inicio.
- Sensación: vestuario antes del combate, concentración, foco.

### 2. MODO ENTRENAMIENTO: beat potente
- 88–96 BPM, boom-bap moderno con bombo y caja con palmada en 2 y 4, hi-hats con swing y 808 profundo.
- Golpes de metales en los acordes, ostinato de cuerdas a semicorcheas en la segunda mitad.
- Debe sostener 3 minutos de trabajo sin cansar. Evitar voces y letras, para no competir con las indicaciones del coach.

### 3. MODO FINALIZACIÓN: victoria personal
- 70–80 BPM, tonalidad mayor (referencia actual: Si♭ mayor), pads amplios y motivo de metales ascendente.
- Timbales, platillo de apertura y un *swell* final. Sensación: satisfacción y orgullo por el trabajo completado.

### Requisitos técnicos
- Bucles **sin cortes** (el final enlaza con el inicio, con colas de reverb incluidas en el bucle).
- Entrega en `.m4a` (AAC 192 kbps) u `.ogg`; estéreo, 44,1 kHz; picos de −1 dBFS; sonoridad de unos −14 LUFS.
- Mezcla con hueco en 1–3 kHz para que los avisos del cronómetro se oigan.
- **Licencia:** contrato de obra por encargo, o licencia exclusiva perpetua que permita distribución
  comercial en apps, redes sociales y publicidad. No se aceptan samples sin licencia ni interpolaciones
  de obras existentes.

## Elegir la música desde el panel (sin recompilar)

En **FARRACH COACH → Panel → Música** decides qué suena en la app de los clientes:

- **Música en la app de los clientes**: si la desactivas, no suena música para nadie (los avisos del
  cronómetro siguen sonando). Los clientes ven «Tu entrenador desactivó la música».
- Para cada ambiente (Preparación, Entrenamiento, Finalización):
  - **Escuchar** la pista actual antes de guardar.
  - **Subir audio** desde tu teléfono (.mp3, .m4a, .aac, .ogg o .wav, hasta 25 MB).
  - **Usar enlace**: un enlace directo `https://` a un archivo de audio.
  - **Volver a la original**: la pista original de FARRACH PERFORMANCE.
  - **Nombre que verán los clientes** (por ejemplo, «Beat FARRACH Round 1»).
- Pulsa **Guardar música**. Con el servidor en línea, los clientes reciben el cambio al instante.

Cada cliente sigue eligiendo su volumen, si quiere música y si arranca con el cronómetro.

Dónde se guardan los archivos:
- **En línea:** en la carpeta pública `music` del almacenamiento de Supabase. Cualquiera con el enlace puede
  escuchar el archivo; solo el administrador puede subir, cambiar o borrar
  (`supabase/migrations/20261219000000_musica.sql`).
- **Modo local (sin servidor):** se copian a la memoria de la app en ese teléfono. En la versión web sin
  servidor solo se pueden usar enlaces.

**Sube solo música propia o con licencia para uso comercial en una app.** No subas canciones comerciales sin licencia.

## Cambiar las pistas originales (recompilando)

1. Copia los archivos a `assets/audio/`.
2. Si cambias el nombre o el formato, actualiza los `require(...)` en `src/services/audio/tracks.ts`
   y el campo `license` con el titular de derechos.
3. Recompila la app (los audios van empaquetados dentro de ella).

## Cómo funciona el reproductor

- `src/services/audio/AudioEngine.ts` tiene dos canales independientes: música en bucle y avisos.
- Cuando suena un aviso, la música baja al 25 % durante ~1 s (*ducking*) y luego vuelve a su volumen.
- Preferencias por usuario: música activada o desactivada, volumen de música, volumen de avisos, ambiente,
  inicio automático con el cronómetro, vibración y pantalla siempre encendida.
- Con el inicio automático, el cronómetro usa Preparación durante la cuenta inicial, el ambiente elegido
  durante el trabajo y Finalización al terminar.
