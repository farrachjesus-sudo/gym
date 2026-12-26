/** Acepta "@usuario", "usuario" o el enlace del perfil. Devuelve null si no es un usuario válido. */
export function parseInstagram(input: string): string | null {
  const t = input.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/^([^/?:]+)[/?].*$/, '$1');
  return /^[a-z0-9._]{1,30}$/.test(t) && !/^\.|\.$|\.\.|^instagram\.com$/.test(t) ? t : null;
}
export const instagramUrl = (user: string) => `https://www.instagram.com/${user}/`;
