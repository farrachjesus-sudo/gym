const DAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const pad = (n: number) => String(n).padStart(2, '0');
export const dayShort = (d: Date) => DAYS[d.getDay()];
export const fmtDate = (iso: string) => { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
/** Fecha de vencimiento: siempre el día de Costa Rica (UTC-6), aunque el teléfono tenga otra zona horaria. */
export const fmtDue = (iso: string) => { const d = new Date(new Date(iso).getTime() - 6 * 3600e3); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const fmtTime = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const fmtDateTime = (iso: string) => `${dayShort(new Date(iso))} ${fmtDate(iso)} · ${fmtTime(iso)}`;
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthTitle = (d: Date) => `${['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][d.getMonth()]} ${d.getFullYear()}`;
/** Semanas del mes, de lunes a domingo; null = día de otro mes. */
export function monthGrid(year: number, month: number): (Date | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => new Date(year, month, i + 1))];
  return [...cells, ...Array<null>((7 - (cells.length % 7)) % 7).fill(null)];
}
export const sameDay = (a: Date, b: Date) => ymd(a) === ymd(b);

/** "2026-12-20" + "18:30" → ISO local. null si no es válido. */
export function parseLocal(date: string, time: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m || !t) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(t[1]), Number(t[2]));
  return isNaN(d.getTime()) || Number(t[1]) > 23 || Number(t[2]) > 59 ? null : d.toISOString();
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}
