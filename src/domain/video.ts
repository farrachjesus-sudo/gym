/** Clasifica un enlace de video para decidir cómo mostrarlo. */
export type VideoLink =
  | { kind: 'youtube'; id: string; url: string; thumbnail: string }
  | { kind: 'file'; url: string }
  | { kind: 'other'; url: string };

const YT = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

export function parseVideoLink(url: string): VideoLink {
  const u = url.trim();
  const yt = YT.exec(u);
  if (yt) return { kind: 'youtube', id: yt[1], url: u, thumbnail: `https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg` };
  if (/^https:\/\/\S+\.(mp4|m4v|mov|webm|m3u8)(\?\S*)?$/i.test(u)) return { kind: 'file', url: u };
  return { kind: 'other', url: u };
}

export const YOUTUBE_ORIGIN = 'https://farrachjesus-sudo.github.io';
export const youtubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&autoplay=1&mute=1&rel=0&modestbranding=1`;
