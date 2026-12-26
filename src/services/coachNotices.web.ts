/** En la web no hay notificaciones del teléfono: los avisos se ven en la campana. */
export interface Reminder { id: string; at: Date; title: string; body: string; href: string }
export async function notifyNew(_n: unknown[], _clientId?: string): Promise<void> {}
export async function enableCoachNotices(): Promise<boolean> { return false; }
export async function enableClientNotices(): Promise<boolean> { return false; }
export async function disableCoachNotices(): Promise<void> {}
export async function syncReminders(_l: Reminder[]): Promise<void> {}
export async function testNotice(): Promise<boolean> { return false; }
export async function testClientNotice(): Promise<boolean> { return false; }
export function onNoticeTap(_open: (href: string) => void, _client = false): () => void { return () => {}; }
