import React from 'react';
import { Linking, Pressable, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, PRIVACY_URL, spacing, type } from '../theme';

export function ConsentCheck({ checked, onChange, children, privacy }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; privacy?: boolean }) {
  return (
    <>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)}
        style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginBottom: spacing.md }}>
        <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={colors.gold} />
        <Text style={[type.small, { flex: 1 }]}>{children}</Text>
      </Pressable>
      {privacy ? <Text onPress={() => Linking.openURL(PRIVACY_URL)} style={[type.small, { color: colors.gold, marginBottom: spacing.md }]}>Leer la política de privacidad</Text> : null}
    </>
  );
}
