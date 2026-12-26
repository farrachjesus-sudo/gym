import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import * as api from '../../data/api';
import type { ExerciseVideo } from '../../domain/models';
import { colors, type } from '../../theme';
import { Logo } from '../brand';
import { FilePlayer } from './FilePlayer';

/** Video oficial: pide un enlace temporal al repositorio de Farrach Performance y lo reproduce con la marca encima. */
export function TechniquePlayer({ video, compact = false }: { video: ExerciseVideo; compact?: boolean }) {
  const [attemptNo, setAttemptNo] = useState(0);
  const [res, setRes] = useState<{ url?: string; error?: string }>({});
  useEffect(() => {
    let live = true;
    api.exerciseVideoUrl(video.path).then((url) => { if (live) setRes({ url }); }, () => { if (live) setRes({ error: 'No se pudo cargar el video. Toca para reintentar.' }); });
    return () => { live = false; };
  }, [video.path, attemptNo]);
  const retry = () => { setRes({}); setAttemptNo((n) => n + 1); };
  return (
    <View style={{ flex: 1, backgroundColor: '#000', overflow: 'hidden' }}>
      {res.url ? <FilePlayer url={res.url} compact={compact} onRetry={retry} /> : (
        <Pressable disabled={!res.error} accessibilityRole="button" onPress={retry} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
          {res.error ? (compact ? null : <Text style={[type.small, { textAlign: 'center' }]}>{res.error}</Text>) : <ActivityIndicator color={colors.gold} />}
        </Pressable>
      )}
      {compact ? null : <View pointerEvents="none" style={{ position: 'absolute', top: 8, left: 8, opacity: 0.9 }}><Logo size={30} /></View>}
    </View>
  );
}
