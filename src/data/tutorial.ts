/**
 * Pasos de los videos tutoriales (assets/videos). Se muestran también como texto bajo el video.
 * Los videos se generaron con capturas reales de la app y datos de ejemplo (cliente ficticio).
 */
export interface TutorialStep { title: string; text: string }

export const CLIENT_TUTORIAL: TutorialStep[] = [
  { title: "Bienvenido a FARRACH PERFORMANCE", text: "Abre la app y toca «Crear mi cuenta»." },
  { title: "Crea tu cuenta", text: "Escribe tu nombre completo, tu correo y una contraseña." },
  { title: "Paga por SINPE Móvil", text: "Paga ₡2.500 al número que ves en la app y copia tu referencia." },
  { title: "Sube la foto del SINPE", text: "Tu entrenador la recibe al instante y revisa el pago en su banco." },
  { title: "Tu asistente", text: "Cuando se confirma tu pago, el asistente te avisa y te da tu código de acceso." },
  { title: "Tu inicio", text: "Tu próxima sesión, tus rutinas y el podio del mes." },
  { title: "Tu rutina", text: "Series, repeticiones y descanso de cada ejercicio. Registra tus cargas al terminar." },
  { title: "Cronómetro y VER TÉCNICA", text: "Consulta la técnica del ejercicio sin detener el cronómetro." },
  { title: "Reserva tu sesión", text: "Elige el día y reserva tu plaza. Verás cuántas quedan." },
  { title: "Mi progreso", text: "Registra tus medidas y consulta tus entrenamientos completados." },
  { title: "Mi mensualidad", text: "Mira cuándo vence tu mes y sube la foto del SINPE. Te avisamos 3 días antes." },
  { title: "Mi entrenador", text: "Recibe los mensajes de tu entrenador y respóndele." },
];

export const COACH_TUTORIAL: TutorialStep[] = [
  { title: "Tu panel", text: "Desde aquí administras clientes, pagos, rutinas, sesiones, videos y mensajes." },
  { title: "Pagos por revisar", text: "Aquí ves quién avisó que pagó, con la foto del SINPE. Revisa siempre tu banco antes de confirmar." },
  { title: "Clientes", text: "La cuenta se activa sola. Verás cuándo vence el mes de cada cliente." },
  { title: "Mensualidad", text: "En la ficha confirmas el pago del mes, cobras en efectivo o regalas un mes." },
  { title: "Rutinas", text: "Crea rutinas de boxeo, fuerza, preparación física y funcional, o usa las plantillas." },
  { title: "Asigna la rutina", text: "Elige ejercicios, series y descansos, y asígnala a uno o varios clientes." },
  { title: "Sesiones y plazas", text: "Crea horarios 1:1 o de grupo reducido. La app nunca permite más de 6 personas." },
  { title: "Videos de técnica", text: "Sube tu video vertical, revisa los criterios, apruébalo y publícalo. Tus clientes lo ven en la app y en la web." },
  { title: "Instagram y Flow", text: "Agrega tu Instagram y copia los textos para crear intros en Google Flow." },
  { title: "Mensajes", text: "Escribe a un cliente o envía un comunicado a todos." },
];
