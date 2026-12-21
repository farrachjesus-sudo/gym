/**
 * FARRACH PERFORMANCE — Sistema de diseño.
 * Negro: autoridad y disciplina · Dorado: excelencia · Blanco: claridad.
 */
export const colors = {
  black: '#080808',
  gold: '#C9A66B',
  white: '#FFFFFF',
  graphite: '#171717',
  // Derivados (siempre a partir de la paleta principal)
  goldSoft: 'rgba(201,166,107,0.14)',
  goldLine: 'rgba(201,166,107,0.35)',
  goldDeep: '#8E7344',
  surface: '#111111',
  surfaceHigh: '#1F1F1F',
  border: '#262626',
  textMuted: '#9A9A9A',
  textDim: '#6B6B6B',
  danger: '#E0645A',
  success: '#7FBF8E',
  warning: '#E3B65A',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 6, md: 12, lg: 18, xl: 28, pill: 999 } as const;

export const type = {
  display: { fontSize: 34, fontWeight: '800' as const, letterSpacing: 2, color: colors.white },
  title: { fontSize: 22, fontWeight: '800' as const, letterSpacing: 1.2, color: colors.white },
  subtitle: { fontSize: 16, fontWeight: '700' as const, letterSpacing: 0.6, color: colors.white },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22, color: colors.white },
  small: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18, color: colors.textMuted },
  overline: { fontSize: 11, fontWeight: '700' as const, letterSpacing: 3, color: colors.gold },
};

/** Política de privacidad pública (requerida por Google Play). */
export const PRIVACY_URL = 'https://github.com/farrachjesus-sudo/gym/blob/main/docs/PRIVACIDAD.md';

export const BRAND = {
  name: 'FARRACH PERFORMANCE',
  slogan: 'STRENGTH · CONTROL · PERFORMANCE',
  philosophy: 'TÉCNICA · FORTALEZA · SEGURIDAD',
  motto: 'Un coach que te entiende, te cuida y te ayuda a alcanzar tu máximo potencial.',
  /** Teléfono para comentarios y sugerencias (Costa Rica, +506). */
  feedbackPhone: '7008-1490',
  feedbackPhoneE164: '+50670081490',
  /** SINPE Móvil donde los clientes pagan la inscripción (+506 7192 2679). */
  sinpePhone: '71922679',
} as const;
