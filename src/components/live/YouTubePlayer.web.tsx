import React from 'react';
import { youtubeEmbedUrl } from '../../domain/video';

export function YouTubePlayer({ id }: { id: string }) {
  return <iframe title="Video de técnica" src={youtubeEmbedUrl(id)} allow="autoplay; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" style={{ border: 0, width: '100%', height: '100%', background: '#000' }} />;
}
