/** Moneda principal del negocio: colón costarricense (CRC). */

/** Tarifa de inscripción. ÚNICO precio fijado por la marca; el resto se define desde el panel. */
export const ENROLLMENT_FEE_CRC = 2500;

/** Formatea un entero en colones: 2000 → "₡2.000". Sin depender de Intl (Hermes/Android). */
export function formatCRC(amount: number): string {
  const n = Math.round(Math.abs(amount));
  const digits = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0 ? '-' : ''}₡${digits}`;
}

/** Convierte texto del usuario ("2.000", "₡ 2000") a entero CRC; null si no es válido. */
export function parseCRC(input: string): number | null {
  const clean = input.replace(/[₡\s.]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const value = Math.round(Number(clean));
  return Number.isFinite(value) && value >= 0 ? value : null;
}
