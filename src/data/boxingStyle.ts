/**
 * Referencias de estilo para grabar los videos de boxeo (solo las ve el entrenador). Investigación y fuentes: docs/ESTILO_BOXEO.md.
 * Son una guía de qué enfatizar en cada toma: la técnica base es la de la biblioteca y la valida el entrenador.
 */
const NOTES: Record<string, string[]> = {
  'bx-guardia': ['Bivol y Argüello: guardia alta, mano trasera junto al rostro.', 'Tyson: variante con guantes en los pómulos y codos cerrados. Preséntala como opción avanzada, no como la guardia base.'],
  'bx-jab': ['Bivol: el jab mide la distancia y prepara lo que sigue. Toma lateral que muestre la entrada y la salida.', 'Argüello: jab recto y constante, sin balancear el cuerpo.'],
  'bx-cross': ['Argüello: derecha recta y directa, con postura erguida. Toma lateral de la línea del puño.', 'Muestra de cerca el giro del pie y la cadera.'],
  'bx-jabcross': ['Bivol: 1-2 con entrada y salida. Que se vea el paso de regreso.', 'Argüello: los dos golpes rectos, uno detrás del otro, y vuelta a guardia alta.'],
  'bx-gancho': ['Argüello: gancho de izquierda compacto, después de los rectos.', 'Tyson: gancho corto que nace de las piernas tras esquivar.'],
  'bx-uppercut': ['Tyson: golpe corto que sube al salir de la esquiva, con el impulso de las piernas.', 'Toma en 45° para ver rodillas, cadera y puño a la vez.'],
  'bx-defensa': ['Tyson: esquivar y responder. La bajada sale de las rodillas, no de la espalda.', 'Bivol: guardia alta y salida con pivote.'],
  'bx-desplaz': ['Bivol: pasos cortos adelante y atrás, laterales y pivote. Toma de cuerpo completo y otra solo de los pies.'],
  'bx-manoplas': ['Tres bloques: distancia y salida (Bivol), rectos largos (Argüello), esquiva y respuesta corta (Tyson).'],
  'bx-saco': ['Un round por estilo: jab y salida (Bivol), rectos a distancia (Argüello), ganchos y uppercuts de cerca (Tyson).'],
};
const DEFAULT = ['Elige qué referencia encaja con este ejercicio: distancia (Bivol), golpes rectos (Argüello) o corta distancia y esquiva (Tyson).'];
export const styleNotes = (exerciseId: string) => NOTES[exerciseId] ?? DEFAULT;
