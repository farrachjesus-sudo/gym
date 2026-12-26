/** En el navegador: abre el video para guardarlo y subirlo desde Instagram. */
export async function shareVideo(url: string, _name: string): Promise<void> {
  window.open(url, '_blank', 'noopener');
}
