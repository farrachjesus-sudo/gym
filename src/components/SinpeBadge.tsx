import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Logo } from './brand';
import { BRAND, colors, radius, spacing } from '../theme';

/** "71922679" → "+506 7192 2679" */
export const sinpeInternational = (d = BRAND.sinpePhone) => (d.length === 8 ? `+506 ${d.slice(0, 4)} ${d.slice(4)}` : d);

/** Insignia de SINPE Móvil con el logo: el número oficial para pagar, con botón para copiarlo. */
export function SinpeBadge({ compact = false }: { compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`SINPE Móvil ${sinpeInternational()}. Tocar para copiar.`}
      onPress={async () => { await Clipboard.setStringAsync(BRAND.sinpePhone); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      style={{ borderRadius: radius.lg, overflow: 'hidden', marginVertical: spacing.sm }}>
      <LinearGradient colors={['#1B1710', '#0A0A0A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: compact ? spacing.sm : spacing.md, borderWidth: 1.5, borderColor: colors.gold, borderRadius: radius.lg }}>
        <Logo size={compact ? 44 : 58} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.gold, fontSize: 11, fontWeight: '800', letterSpacing: 2.5 }}>SINPE MÓVIL · FARRACH</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: colors.white, fontSize: compact ? 19 : 23, fontWeight: '900', letterSpacing: 0.5, marginTop: 2 }}>{sinpeInternational()}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{copied ? 'Número copiado ✓' : 'Toca para copiar el número'}</Text>
        </View>
        <Ionicons name={copied ? 'checkmark-circle' : 'copy-outline'} size={22} color={colors.gold} />
      </LinearGradient>
    </Pressable>
  );
}
