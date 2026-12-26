import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ExerciseVideo } from '../../domain/models';
import { colors, radius, spacing, type } from '../../theme';
import { TechniquePlayer } from './TechniquePlayer';

/** Video oficial en la ficha del ejercicio. Solo se descarga cuando se toca. */
export function OfficialVideo({ video }: { video: ExerciseVideo }) {
  const [on, setOn] = useState(false);
  return (
    <View style={{ marginBottom: spacing.md }}>
      {on ? (
        <View style={{ alignSelf: 'center', width: '78%', maxWidth: 340, aspectRatio: 9 / 16, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.goldLine }}>
          <TechniquePlayer key={video.id} video={video} />
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Ver video oficial" onPress={() => setOn(true)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.gold, backgroundColor: colors.graphite }}>
          <Ionicons name="play-circle" size={44} color={colors.gold} />
          <View style={{ flex: 1 }}>
            <Text style={type.overline}>VIDEO OFICIAL</Text>
            <Text style={type.small}>Farrach Performance · {Math.round(video.durationSec)} s</Text>
          </View>
        </Pressable>
      )}
    </View>
  );
}
