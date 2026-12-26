import type { Notice } from '../domain/notices';
/** En la web no hay notificaciones del teléfono: los avisos se ven en la campana del panel. */
export async function notifyNew(_n: Notice[]): Promise<void> {}
export async function enableCoachNotices(): Promise<boolean> { return false; }
export async function disableCoachNotices(): Promise<void> {}
export async function testNotice(): Promise<boolean> { return false; }
export function onNoticeTap(_open: (href: string) => void): () => void { return () => {}; }
