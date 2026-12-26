/**
 * Pasos de los videos tutoriales (assets/videos). Se muestran también como texto bajo el video.
 * Los videos se generaron con capturas reales de la app y datos de ejemplo (cliente ficticio y enlace de pago de ejemplo).
 */
export interface TutorialStep { title: string; text: string }

export const CLIENT_TUTORIAL: TutorialStep[] = [
  { title: "Bienvenido a FARRACH PERFORMANCE", text: "Abre la app y toca «Comenzar mi inscripción»." },
  { title: "Comienza tu entrenamiento", text: "La inscripción cuesta ₡2.500. Toca «Solicitar inscripción»." },
  { title: "Tus datos", text: "Completa el formulario: objetivo, experiencia y modalidad (1:1 o grupo reducido)." },
  { title: "Paga por SINPE Móvil", text: "Copia el número y la referencia, y paga ₡2.500 por SINPE Móvil desde la app de tu banco." },
  { title: "Activa tu cuenta", text: "Escribe tu correo, el código que te dio tu entrenador y crea tu contraseña." },
  { title: "Tu inicio", text: "Tu resumen: próxima sesión, rutinas y novedades de tu entrenador." },
  { title: "Mi entrenamiento", text: "Aquí están las rutinas que tu entrenador preparó para ti." },
  { title: "Tu rutina", text: "Cada ejercicio con series, repeticiones y descanso. Registra tus cargas al terminar." },
  { title: "Técnica y seguridad", text: "Instrucciones paso a paso, puntos de seguridad y el video de demostración." },
  { title: "Cronómetro de entrenamiento", text: "Trabajo, descanso y ciclos, con música y avisos claros." },
  { title: "Reserva tu sesión", text: "Elige el día y reserva tu plaza. Verás cuántas quedan." },
  { title: "Mi progreso", text: "Registra medidas y consulta tus entrenamientos completados." },
  { title: "Mi entrenador", text: "Recibe los mensajes de tu entrenador y respóndele." },
];

export const COACH_TUTORIAL: TutorialStep[] = [
  { title: "Instala tu panel", text: "La primera vez creas tu cuenta de administrador con el código de instalación del servidor." },
  { title: "Tu panel", text: "Desde aquí administras clientes, inscripciones, pagos, rutinas, sesiones y mensajes." },
  { title: "Cobro por SINPE Móvil", text: "Tus clientes pagan a tu SINPE Móvil. Si quieres, agrega aquí un enlace de pago con tarjeta (aquí, uno de ejemplo)." },
  { title: "Solicitudes de inscripción", text: "Las solicitudes llegan al instante. Toca una para revisarla." },
  { title: "Revisa la solicitud", text: "Verás sus datos y la referencia que escribió en la descripción del SINPE." },
  { title: "Registra el pago", text: "Cuando veas el SINPE en tu banco, registra el pago con el número de comprobante." },
  { title: "Código de activación", text: "Confirma el pago y la inscripción. Entrega el código al cliente por un canal privado." },
  { title: "Rutinas", text: "Crea rutinas de boxeo, fuerza, preparación física y funcional, o usa las plantillas." },
  { title: "Asigna la rutina", text: "Elige ejercicios, series y descansos, y asígnala a uno o varios clientes." },
  { title: "Sesiones y plazas", text: "Crea horarios 1:1 o de grupo reducido. La app nunca permite más de 6 personas." },
  { title: "Videos de ejercicios", text: "Sube tu video vertical, revisa los criterios, apruébalo y publícalo. Tus clientes lo ven en la app y en la web." },
  { title: "Mensajes", text: "Escribe a un cliente o envía un comunicado a todos." },
];
