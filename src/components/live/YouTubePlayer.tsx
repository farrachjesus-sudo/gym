import React from 'react';
import { WebView } from 'react-native-webview';
import { youtubeEmbedUrl, YOUTUBE_ORIGIN } from '../../domain/video';

/** YouTube dentro de la app. Empieza sin sonido para no tapar los avisos del cronómetro. */
export function YouTubePlayer({ id }: { id: string }) {
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;background:#000;overflow:hidden;display:block}</style><iframe src="${youtubeEmbedUrl(id)}" allow="autoplay; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  return (
    <WebView source={{ html, baseUrl: YOUTUBE_ORIGIN }} style={{ flex: 1, backgroundColor: '#000' }} allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false} scrollEnabled={false}
      // Los enlaces del reproductor no sacan al cliente del entrenamiento.
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(r) => /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(r.url) || r.url.startsWith(YOUTUBE_ORIGIN) || r.url.startsWith('about:')} />
  );
}
