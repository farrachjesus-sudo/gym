/**
 * Textos para Google Flow: intros, fondos y promociones. A propósito no muestran a nadie ejecutando un ejercicio
 * (la técnica solo la graba el entrenador) ni imitan a boxeadores o personas reales. El logo se añade al editar.
 */
export const FLOW_URL = 'https://labs.google/fx/tools/flow';
const LOOK = 'Vertical 9:16, cinematic, minimalist premium sports look. Deep black background (#080808), warm gold rim light (#C9A66B), clean white highlights. Slow, stable camera. No text, no logos, no identifiable people, no music with lyrics.';
export const FLOW_PROMPTS = [
  { title: 'Intro de los videos', use: 'Primeros 2 segundos. Pon tu logo encima al editar.', prompt: `A thin line of gold light sweeps across a black surface with fine dust in the air, then settles into an empty dark center with room for a logo. ${LOOK}` },
  { title: 'Guantes', use: 'Historia o anuncio de inscripción.', prompt: `Close-up of black leather boxing gloves with gold stitching resting on a dark wooden bench, light slowly moving over the leather texture. ${LOOK}` },
  { title: 'El saco', use: 'Fondo para una frase o un horario.', prompt: `A black heavy bag hanging still in a dark boutique gym, a single gold backlight, soft haze, the camera slowly pushes in. Nobody in the scene. ${LOOK}` },
  { title: 'Vendas', use: 'Mensaje de disciplina y preparación.', prompt: `Extreme close-up of a white hand wrap unrolling slowly over a black surface, fabric texture in sharp focus, gold edge light. ${LOOK}` },
  { title: 'Fuerza', use: 'Promoción del área de fuerza.', prompt: `Macro shot of a barbell and black iron plates in a dark gym, chalk dust drifting through a gold beam of light. Nobody in the scene. ${LOOK}` },
  { title: 'Cierre', use: 'Últimos 2 segundos, con tu logo y tu Instagram.', prompt: `Gold light fades out over an empty boxing ring corner until only a soft glow remains on black, with empty space in the center. ${LOOK}` },
];
