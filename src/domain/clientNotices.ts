import { formatCRC } from './money';
import type { Streak } from './streak';

/** Aviso para un cliente (o para el fisioterapeuta). */
export interface ClientNotice { id: string; at: string; kind: 'mensaje' | 'fisio' | 'rutina' | 'pago' | 'racha' | 'novedad'; title: string; body: string; href: string; seen?: boolean }

export interface ClientNoticeSource {
  userId: string;
  messages: { id: string; fromId: string; toId: string; body: string; createdAt: string; readBy: string[] }[];
  routines: { id: string; name: string; updatedAt: string }[];
  payments: { id: string; clientId?: string; amountCRC: number; status: string; confirmedAt?: string }[];
  posts: { id: string; title: string; published: boolean; createdAt: string }[];
  physio: PhysioPing[];
  milestones?: Streak['milestones'];
}
/** Mensaje del chat de fisioterapia sin su contenido: es dato de salud y no debe salir en la pantalla bloqueada. */
export interface PhysioPing { id: string; sender: 'client' | 'physio'; clientId: string; at: string; read: boolean }

const cut = (s: string) => (s.length > 140 ? `${s.slice(0, 137)}…` : s);

/** Avisos del cliente, del más nuevo al más viejo. */
export function buildClientNotices(s: ClientNoticeSource): ClientNotice[] {
  const out: ClientNotice[] = [
    ...s.messages.filter((m) => m.toId === s.userId && m.fromId !== s.userId).map((m): ClientNotice => ({
      id: `men-${m.id}`, at: m.createdAt, kind: 'mensaje', title: '💬 Mensaje de tu entrenador', body: cut(m.body), href: '/entrenador', seen: m.readBy.includes(s.userId),
    })),
    ...s.routines.map((r): ClientNotice => ({
      id: `rut-${r.id}-${r.updatedAt}`, at: r.updatedAt, kind: 'rutina', title: '🥊 Tu rutina está lista', body: `${r.name}: tu entrenador la preparó o la actualizó.`, href: `/rutina/${r.id}`,
    })),
    ...s.payments.filter((p) => p.clientId === s.userId && p.status === 'confirmado' && p.confirmedAt).map((p): ClientNotice => ({
      id: `pag-${p.id}`, at: p.confirmedAt!, kind: 'pago', title: '✅ Pago confirmado', body: `Recibimos tu pago${p.amountCRC ? ` de ${formatCRC(p.amountCRC)}` : ''}. ¡A entrenar!`, href: '/mensualidad',
    })),
    ...s.posts.filter((p) => p.published).map((p): ClientNotice => ({ id: `nov-${p.id}`, at: p.createdAt, kind: 'novedad', title: '📣 Novedad', body: cut(p.title), href: '/inicio' })),
    ...s.physio.filter((p) => p.sender === 'physio').map((p): ClientNotice => ({
      id: `fis-${p.id}`, at: p.at, kind: 'fisio', title: '🩺 Fisioterapia', body: 'El fisioterapeuta te respondió. Abre la app para leerlo.', href: '/fisioterapia', seen: p.read,
    })),
    ...(s.milestones ?? []).map((m): ClientNotice => ({
      id: `rac-${m.days}-${m.at}`, at: m.at, kind: 'racha', title: `🔥 ¡${m.days} días de racha!`, body: 'Tu constancia se nota. Sigue así.', href: '/progreso',
    })),
  ];
  return out.filter((n) => n.at).sort((a, b) => b.at.localeCompare(a.at));
}

/** Avisos del fisioterapeuta: un cliente le escribió. */
export const buildPhysioNotices = (pings: PhysioPing[]): ClientNotice[] => pings.filter((p) => p.sender === 'client')
  .map((p): ClientNotice => ({ id: `fis-${p.id}`, at: p.at, kind: 'fisio', title: '🩺 Mensaje de un cliente', body: 'Un cliente te escribió. Abre la app para leerlo.', href: `/fisio/${p.clientId}`, seen: p.read }))
  .sort((a, b) => b.at.localeCompare(a.at));
