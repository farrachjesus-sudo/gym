import { requireOptionalNativeModule } from 'expo';
import type { VideoPick } from '../data/common';
import { targetHeight, VIDEO_BITRATE } from '../domain/videos';

interface Converted { uri: string; width: number; height: number; durationMs: number; size: number }
/** Solo Android (modules/farrach-video). */
const native = requireOptionalNativeModule<{ convert(uri: string, height: number, bitrate: number): Promise<Converted> }>('FarrachVideo');
export const canConvert = !!native;

/** MP4 H.264 a 1080p y unos 2,5 Mbps: 45 s pesan cerca de 15 MB, sin importar cómo grabe el teléfono. */
export async function convertVideo(p: VideoPick): Promise<VideoPick> {
  if (!native) return p;
  const r = await native.convert(p.uri, targetHeight(p.width, p.height), VIDEO_BITRATE);
  return { uri: r.uri, width: r.width, height: r.height, durationSec: r.durationMs / 1000, size: r.size, mimeType: 'video/mp4' };
}
