import React from 'react';
import { View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { radius } from '../theme';

/** Reproductor de los videos tutoriales incluidos en la app. */
export function InlineVideo({ source, aspect = 16 / 9 }: { source: number; aspect?: number }) {
  const player = useVideoPlayer(source, (p) => { p.loop = false; });
  return (
    <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000', aspectRatio: aspect, width: '100%' }}>
      <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls contentFit="contain"
        fullscreenOptions={{ enable: true }} />
    </View>
  );
}
