import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useEvent } from 'expo';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import type { IconName } from '../ui';
import { colors, type } from '../../theme';

const toggleSound = (p: VideoPlayer) => { p.muted = !p.muted; };

function Ctl({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,8,8,0.7)' }}>
      <Ionicons name={icon} size={20} color={colors.gold} />
    </Pressable>
  );
}

/** Video .mp4 con controles propios. Solo gobierna el video: no recibe ni emite nada del cronómetro. */
export function FilePlayer({ url, compact, onRetry }: { url: string; compact: boolean; onRetry: () => void }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers'; // no quita el sonido a la música ni a los avisos
    p.bufferOptions = { preferredForwardBufferDuration: 10 }; // conexiones móviles: no descargar de más
  });
  useEffect(() => { player.play(); }, [player]); // tras montar la vista: en la web, antes no arranca
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { muted } = useEvent(player, 'mutedChange', { muted: player.muted });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls={false} contentFit="contain" />
      {status === 'loading' && !compact ? <Text style={[type.small, { position: 'absolute', top: '45%', left: 0, right: 0, textAlign: 'center' }]}>Cargando video…</Text> : null}
      {status === 'error' && !compact ? (
        <Pressable accessibilityRole="button" onPress={onRetry}
          style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <Text style={[type.small, { textAlign: 'center' }]}>No se pudo cargar el video. Toca para reintentar.</Text>
        </Pressable>
      ) : null}
      {!compact && status !== 'error' ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 8, flexDirection: 'row', gap: 10, justifyContent: 'center' }}>
          <Ctl icon="play-back" label="Repetir video" onPress={() => { player.replay(); player.play(); }} />
          <Ctl icon={muted ? 'volume-mute' : 'volume-high'} label={muted ? 'Activar sonido del video' : 'Silenciar video'} onPress={() => toggleSound(player)} />
          <Ctl icon={isPlaying ? 'pause' : 'play'} label={isPlaying ? 'Pausar video' : 'Reproducir video'} onPress={() => { if (player.playing) player.pause(); else player.play(); }} />
        </View>
      ) : null}
    </View>
  );
}
