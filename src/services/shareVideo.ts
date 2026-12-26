import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Descarga el video a la memoria temporal y abre el menú de compartir del teléfono (Instagram, WhatsApp…). */
export async function shareVideo(url: string, name: string): Promise<void> {
  const dir = new Directory(Paths.cache, 'compartir');
  if (dir.exists) dir.delete();
  dir.create();
  const file = await File.downloadFileAsync(url, new File(dir, `${name}.mp4`));
  await Sharing.shareAsync(file.uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4', dialogTitle: 'Publicar video' });
}
