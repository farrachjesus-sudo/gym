# Ficha de Google Play — FARRACH PERFORMANCE

Textos y recursos listos para copiar en Play Console (**Presencia en Google Play → Ficha principal de Play Store**).

## Datos de la app

| Campo | Valor |
|---|---|
| Nombre de la app (máx. 30) | `FARRACH PERFORMANCE` |
| Paquete | `com.farrachperformance.cliente` (app de clientes; no se puede cambiar después de la primera subida) |
| Categoría | Salud y bienestar |
| Idioma predeterminado | Español (Latinoamérica) – es-419 |
| País | Costa Rica |
| Precio | Gratis (la inscripción de ₡2.000 se paga fuera de la app y la confirma el entrenador) |
| Anuncios | No contiene anuncios |
| Contacto | Teléfono / WhatsApp +506 7008-1490 (agrega también un correo: Play Console lo exige) |
| Política de privacidad | https://github.com/farrachjesus-sudo/gym/blob/main/docs/PRIVACIDAD.md |

## Descripción breve (máx. 80 caracteres)

```
Boxeo técnico, fuerza y preparación física con tu coach. STRENGTH · CONTROL.
```

(76 caracteres)

## Descripción completa (máx. 4000 caracteres)

```
FARRACH PERFORMANCE es la app oficial de nuestra marca boutique de entrenamiento personal, especializada en boxeo técnico, entrenamiento de fuerza y preparación física integral.

STRENGTH · CONTROL · PERFORMANCE
TÉCNICA · FORTALEZA · SEGURIDAD

"Un coach que te entiende, te cuida y te ayuda a alcanzar tu máximo potencial."

No buscamos convertir a todas las personas en boxeadores. Usamos los fundamentos del boxeo y las ciencias del ejercicio para desarrollar personas más fuertes, ágiles, coordinadas y físicamente capaces.

INSCRIPCIÓN
• Solicita tu inscripción desde la app (₡2.000 CRC).
• Tu entrenador confirma el pago y activa tu cuenta.

TU ÁREA PRIVADA
• Inicio con tu próxima sesión.
• Mi entrenamiento y Mis rutinas, adaptadas a tus objetivos.
• Calendario y reservas.
• Mi progreso: cargas, repeticiones y medidas.
• Mensajes de tu entrenador.

CUATRO ÁREAS DE ENTRENAMIENTO
• Boxeo técnico: guardia, jab, cross, ganchos, uppercuts, defensa, desplazamientos, combinaciones, manoplas y saco.
• Fuerza e hipertrofia: tren superior, tren inferior, barras, mancuernas y trabajo multiarticular.
• Preparación física: resistencia, velocidad, coordinación, agilidad y control corporal.
• Entrenamiento funcional: HIIT, circuitos, intervalos y movilidad.

CRONÓMETRO DE INTERVALOS
• Cronómetro circular con trabajo, descanso, ciclos y ejercicio actual / siguiente.
• Avisos sonoros claros, incluso con música.
• Mantiene el tiempo correcto si cambias de app o recibes una llamada.

MÚSICA ORIGINAL
Tres ambientes musicales propios de FARRACH PERFORMANCE: Preparación, Entrenamiento y Finalización, con control de volumen independiente para la música y los avisos.

MODALIDADES
• Entrenamiento personal 1:1.
• Grupos reducidos de máximo seis personas.

Tus datos son tuyos: puedes consultar la política de privacidad y eliminar tu cuenta desde tu perfil.

Comentarios y sugerencias: WhatsApp +506 7008-1490.
```

## Recursos gráficos (carpeta `store/`)

| Recurso | Archivo | Requisito de Google |
|---|---|---|
| Ícono | `icono-512.png` | 512 × 512 PNG |
| Gráfico de funciones | `grafico-1024x500.png` | 1024 × 500 PNG/JPG |
| Capturas de teléfono | `capturas/01…08.png` | 2 a 8 capturas, 1080 × 1920 |

Las capturas se tomaron con datos de ejemplo (cliente "Ana Rodríguez", ficticio). Sustitúyelas por capturas con fotos propias cuando las tengas.

## Seguridad de los datos (respuestas sugeridas)

Revisa cada respuesta: tú eres responsable de lo que declaras.

**Versión actual (1.0.x, datos solo en el teléfono):** los datos se guardan únicamente en el dispositivo y no se envían a ningún servidor. Según la definición de Google, los datos que no salen del dispositivo **no se consideran "recopilados"**, así que la respuesta es:

- ¿Tu app recopila o comparte datos de usuario? → **No**.

**Con el servidor en línea** (ver `docs/BACKEND.md`), los datos salen del teléfono y el formulario debe declararlos:

| Tipo de dato | Recopilado | Compartido | Obligatorio | Finalidad |
|---|---|---|---|---|
| Nombre | Sí | No | Sí | Funcionalidad de la app, gestión de la cuenta |
| Correo electrónico | Sí | No | Sí | Gestión de la cuenta |
| Teléfono | Sí | No | Sí | Comunicación con el entrenador |
| Salud y actividad física (objetivo, lesiones, medidas, cargas) | Sí | No | Opcional | Personalizar el entrenamiento |
| Mensajes en la app | Sí | No | Opcional | Comunicación con el entrenador |
| Información de pagos (importe, fecha) | Sí | No | Sí | Registro de la inscripción (no se procesan tarjetas en la app) |

- Datos cifrados en tránsito: Sí (HTTPS).
- El usuario puede pedir que se eliminen: Sí (en la app y por WhatsApp).
- Compartido con terceros: No. Supabase es un proveedor de servicios que procesa los datos en tu nombre; según Google, eso no cuenta como "compartir".

## Eliminación de cuenta

- En la app: **Perfil → Eliminar mi cuenta** (cliente) o **Ajustes → Eliminar cuenta y todos los datos** (administrador).
- Enlace web para Play Console: https://github.com/farrachjesus-sudo/gym/blob/main/docs/PRIVACIDAD.md (sección de eliminación de datos).

## Clasificación de contenido

Cuestionario IARC: sin violencia gráfica (el boxeo es técnica deportiva, sin combate), sin contenido sexual, sin lenguaje ofensivo, sin compras dentro de la app, con comunicación entre usuarios limitada (mensajes entrenador ↔ cliente). Resultado esperado: apta para todos / PEGI 3.

## Público objetivo

18 años o más (recomendado: así no aplica la política de Familias). La política de privacidad exige autorización de un tutor para menores.
