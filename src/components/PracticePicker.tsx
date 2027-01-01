import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SectionTitle, Segmented } from './ui';
import { guidedId, guidedRoutine, LEVEL_LABEL, LEVELS, levelFrom, THEMES, type GuidedLevel } from '../data/guided';
import { useDb } from '../data/store';
import { useMe } from '../context/AuthContext';
import { colors, radius, spacing, type } from '../theme';

/** «¿Qué quieres practicar?»: el cliente elige el tema y se abre una rutina para su condición física. */
export function PracticePicker() {
  const me = useMe();
  const db = useDb();
  const [level, setLevel] = useState<GuidedLevel>(() => levelFrom(me.profile?.experience));
  const themes = THEMES.filter((t) => guidedRoutine(guidedId(t.id, level), db.exercises));
  if (!themes.length) return null;
  return (
    <>
      <SectionTitle overline="TÚ ELIGES" title="¿Qué quieres practicar?" />
      <Segmented<GuidedLevel> value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {themes.map((t) => (
          <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Practicar ${t.label}`} onPress={() => router.push(`/rutina/${guidedId(t.id, level)}`)}
            style={({ pressed }) => ({ flexGrow: 1, flexBasis: '46%', borderRadius: radius.lg, backgroundColor: colors.graphite, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: 6, opacity: pressed ? 0.8 : 1 })}>
            <Ionicons name={t.icon as 'flash-outline'} size={26} color={colors.gold} />
            <Text style={type.subtitle}>{t.label}</Text>
            <Text style={type.small}>{t.description}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}
