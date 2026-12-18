/**
 * Pasos de los videos tutoriales (assets/videos). Se muestran también como texto bajo el video.
 * Los videos se generaron con capturas reales de la app y datos de ejemplo (cliente ficticio y enlace de pago de ejemplo).
 */
export interface TutorialStep { title: string; text: string }

export const CLIENT_TUTORIAL: TutorialStep[] = [
  { title: "Bienvenido a FARRACH PERFORMANCE", text: "Abre la app y toca «Comenzar mi inscripción»." },
  { title: "Comienza tu entrenamiento", text: "La inscripción cuesta ₡2.000. Toca «Solicitar inscripción»." },
  { title: "Tus datos", text: "Completa el formulario: objetivo, experiencia y modalidad (1:1 o grupo reducido)." },
  { title: "Paga con tarjeta", text: "Toca «Pagar con tarjeta»: pagas ₡2.000 en la página segura del proveedor. Escribe tu referencia en la nota y envía el comprobante por WhatsApp." },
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
  { title: "Cobro con tarjeta", text: "Pega el enlace de pago que generas en tu proveedor. Los clientes verán «Pagar con tarjeta» (aquí, un enlace de ejemplo)." },
  { title: "Solicitudes de inscripción", text: "Las solicitudes llegan al instante. Toca una para revisarla." },
  { title: "Revisa la solicitud", text: "Verás sus datos y la referencia de pago para identificar su cobro." },
  { title: "Registra el pago", text: "Cuando veas el cobro en tu proveedor, registra el pago con el número de transacción." },
  { title: "Código de activación", text: "Confirma el pago y la inscripción. Entrega el código al cliente por un canal privado." },
  { title: "Rutinas", text: "Crea rutinas de boxeo, fuerza, preparación física y funcional, o usa las plantillas." },
  { title: "Asigna la rutina", text: "Elige ejercicios, series y descansos, y asígnala a uno o varios clientes." },
  { title: "Sesiones y plazas", text: "Crea horarios 1:1 o de grupo reducido. La app nunca permite más de 6 personas." },
  { title: "Videos de ejercicios", text: "Pega el enlace de tu video (YouTube no listado o .mp4) y tus clientes lo verán en el ejercicio." },
  { title: "Mensajes", text: "Escribe a un cliente o envía un comunicado a todos." },
];
