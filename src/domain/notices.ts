import { formatCRC } from './money';
import { shownName } from './rules';

/** Aviso para el entrenador: alguien se suscribió, avisó que pagó o pagó en línea. */
export interface Notice { id: string; at: string; kind: 'suscripcion' | 'pago'; title: string; body: string; href: string }

export interface NoticeSource {
  enrollments: { id: string; fullName: string; createdAt: string; feeCRC: number }[];
  claims: { id: string; userId: string; enrollmentId?: string; kind: 'inscripcion' | 'mensualidad'; photo: string; createdAt: string }[];
  payments: { id: string; payerName: string; concept: string; amountCRC: number; provider: string; status: string; confirmedAt?: string }[];
  users: { id: string; name: string }[];
}

/** Lista de avisos, del más nuevo al más viejo. Se calcula con los datos del servidor: no guarda nada aparte. */
export function buildNotices(s: NoticeSource): Notice[] {
  const name = (id: string) => shownName(s.users.find((u) => u.id === id)?.name ?? 'Un cliente');
  const out: Notice[] = [
    ...s.enrollments.filter((e) => e.fullName !== 'Cliente eliminado').map((e): Notice => ({
      id: `ins-${e.id}`, at: e.createdAt, kind: 'suscripcion', title: '🥊 Nueva suscripción',
      body: `${shownName(e.fullName)} se suscribió a FARRACH PERFORMANCE. Primer mes: ${formatCRC(e.feeCRC)}.`, href: `/admin/inscripcion/${e.id}`,
    })),
    ...s.claims.map((c): Notice => ({
      id: `avi-${c.id}`, at: c.createdAt, kind: 'pago', title: c.kind === 'mensualidad' ? '💳 Renovación de mensualidad' : '💳 Pago de inscripción',
      body: `${name(c.userId)} ${c.photo ? 'subió la foto de su SINPE' : 'dice que ya pagó'}. Revisa tu banco y confirma.`, href: '/admin/asistente',
    })),
    ...s.payments.filter((p) => p.provider !== 'manual' && p.status === 'confirmado' && p.confirmedAt).map((p): Notice => ({
      id: `pag-${p.id}`, at: p.confirmedAt!, kind: 'pago', title: '✅ Pago en línea recibido',
      body: `${shownName(p.payerName)} pagó ${formatCRC(p.amountCRC)}.`, href: '/admin/pagos',
    })),
  ];
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export const EPOCH = '1970-01-01T00:00:00.000Z';
/** Avisos posteriores a la última marca. Sin marca (primera vez) no avisa de lo antiguo. */
export function newSince<T extends { at: string }>(notices: T[], mark: string | null): { fresh: T[]; mark: string } {
  const latest = notices[0]?.at ?? mark ?? EPOCH;
  if (mark == null) return { fresh: [], mark: latest };
  return { fresh: notices.filter((n) => n.at > mark), mark: latest > mark ? latest : mark };
}
