import React from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Button, Card } from './ui';
import { parseVideoLink } from '../domain/video';
import { colors, radius, spacing, type } from '../theme';

/** Reproductor dentro de la app, para archivos de video (asset propio o enlace .mp4). */
export function InlineVideo({ source, aspect = 16 / 9 }: { source: number | string; aspect?: number }) {
  const player = useVideoPlayer(source, (p) => { p.loop = false; });
  return (
    <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000', aspectRatio: aspect, width: '100%' }}>
      <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls contentFit="contain"
        fullscreenOptions={{ enable: true }} />
    </View>
  );
}

/**
 * Video de demostración de un ejercicio.
 * - YouTube: miniatura y se abre en YouTube (no se puede incrustar sin WebView).
 * - Archivo .mp4/.mov/.webm: se reproduce dentro de la app.
 * - Otro enlace (Drive, Vimeo…): botón que lo abre.
 */
export function DemoVideo({ url, title }: { url: string; title: string }) {
  const v = parseVideoLink(url);
  return (
    <Card>
      <Text style={[type.overline, { marginBottom: spacing.sm }]}>VIDEO DE DEMOSTRACIÓN</Text>
      {v.kind === 'file' ? <InlineVideo source={v.url} /> : null}
      {v.kind === 'youtube' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Ver video: ${title}`} onPress={() => Linking.openURL(v.url)}
          style={{ borderRadius: radius.lg, overflow: 'hidden', aspectRatio: 16 / 9, backgroundColor: '#000' }}>
          <Image source={{ uri: v.thumbnail }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,8,8,0.35)' }}>
            <Ionicons name="play-circle" size={64} color={colors.gold} />
          </View>
        </Pressable>
      ) : null}
      {v.kind === 'other' ? (
        <Button variant="outline" icon="play-circle-outline" label="Ver demostración" onPress={() => Linking.openURL(v.url)} />
      ) : null}
    </Card>
  );
}
