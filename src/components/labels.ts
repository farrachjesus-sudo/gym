import type { EnrollmentStatus, PaymentStatus } from '../domain/models';

export const STATUS_TONE: Record<EnrollmentStatus, 'gold' | 'warning' | 'success' | 'danger' | 'muted'> = {
  solicitada: 'gold', pendiente_pago: 'warning', pagada: 'success', confirmada: 'success', rechazada: 'danger',
};
export const PAYMENT_TONE: Record<PaymentStatus, 'warning' | 'success' | 'muted'> = {
  registrado: 'warning', confirmado: 'success', anulado: 'muted',
};
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  registrado: 'Por confirmar', confirmado: 'Confirmado', anulado: 'Anulado',
};
