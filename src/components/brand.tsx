import React from 'react';
import { ImageBackground, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGrad, Path, Stop, Text as SvgText } from 'react-native-svg';
import { BRAND, colors, spacing, type } from '../theme';
import { PHOTOS, type PhotoSlot } from '../theme/photos';

/** Monograma FP: anillo dorado con dos guantes estilizados en forma de escudo. */
/** IDs únicos por instancia: en web varias pantallas apiladas comparten documento. */
const useSvgId = (p: string) => `${p}${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;

export function Logo({ size = 72 }: { size?: number }) {
  const g = useSvgId('g');
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Logotipo FARRACH PERFORMANCE">
      <Defs>
        <SvgGrad id={g} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#E4CB98" />
          <Stop offset="0.5" stopColor={colors.gold} />
          <Stop offset="1" stopColor="#8E7344" />
        </SvgGrad>
      </Defs>
      <Circle cx="50" cy="50" r="46" stroke={`url(#${g})`} strokeWidth="2.5" fill="none" />
      <Circle cx="50" cy="50" r="40" stroke={colors.goldLine} strokeWidth="1" fill="none" />
      <Path d="M30 30 L70 30 L66 38 L40 38 L40 47 L60 47 L56 55 L40 55 L40 72 L30 72 Z" fill={`url(#${g})`} />
      <Path d="M52 59 L64 59 C72 59 74 64 74 67 C74 71 71 75 64 75 L58 75 L58 80 L52 80 Z M58 64 L58 70 L63 70 C66 70 67 69 67 67 C67 65 66 64 63 64 Z" fill={colors.white} />
      <G>
        <Line x1="18" y1="50" x2="24" y2="50" stroke={colors.gold} strokeWidth="1.5" />
        <Line x1="76" y1="50" x2="82" y2="50" stroke={colors.gold} strokeWidth="1.5" />
      </G>
    </Svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={[styles.word, compact && { fontSize: 18, letterSpacing: 4 }]}>FARRACH</Text>
      <Text style={[styles.word2, compact && { fontSize: 10, letterSpacing: 6 }]}>PERFORMANCE</Text>
    </View>
  );
}

/** Arte vectorial cinematográfico (se usa si aún no se han añadido fotografías con licencia). */
function CinematicArt({ height }: { height: number }) {
  const beam = useSvgId('beam');
  return (
    <Svg width="100%" height={height} viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgGrad id={beam} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.gold} stopOpacity="0.55" />
          <Stop offset="1" stopColor={colors.gold} stopOpacity="0" />
        </SvgGrad>
      </Defs>
      <Path d="M260 -20 L420 -20 L170 320 L60 320 Z" fill={`url(#${beam})`} opacity="0.35" />
      <Path d="M330 -20 L380 -20 L220 320 L190 320 Z" fill={`url(#${beam})`} opacity="0.25" />
      {/* Saco de boxeo estilizado */}
      <Line x1="300" y1="0" x2="300" y2="60" stroke={colors.goldDeep} strokeWidth="2" />
      <Path d="M270 60 Q300 50 330 60 L334 230 Q300 248 266 230 Z" fill="#121212" stroke={colors.gold} strokeWidth="1.5" opacity="0.9" />
      <Line x1="268" y1="110" x2="332" y2="110" stroke={colors.goldLine} strokeWidth="1" />
      <Line x1="267" y1="180" x2="333" y2="180" stroke={colors.goldLine} strokeWidth="1" />
      <SvgText x="300" y="152" fill={colors.gold} fontSize="20" fontWeight="bold" textAnchor="middle" opacity="0.85">FP</SvgText>
      {[...Array(9)].map((_, i) => (
        <Line key={i} x1={0} y1={40 + i * 30} x2={400} y2={40 + i * 30} stroke={colors.white} strokeOpacity={0.025} strokeWidth={1} />
      ))}
    </Svg>
  );
}

export function Hero({ slot = 'hero', height = 260, overline, title, subtitle, children }: {
  slot?: PhotoSlot; height?: number; overline?: string; title?: string; subtitle?: string; children?: React.ReactNode;
}) {
  const photo: ImageSourcePropType | null = PHOTOS[slot];
  const body = (
    <>
      {!photo ? <CinematicArt height={height} /> : null}
      <LinearGradient colors={['rgba(8,8,8,0.1)', 'rgba(8,8,8,0.55)', colors.black]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: spacing.lg }}>
        {overline ? <Text style={type.overline}>{overline}</Text> : null}
        {title ? <Text style={[type.display, { fontSize: 30, marginTop: 4 }]}>{title}</Text> : null}
        {subtitle ? <Text style={[type.small, { color: '#CFCFCF', marginTop: 6 }]}>{subtitle}</Text> : null}
        {children}
      </View>
    </>
  );
  return photo ? (
    <ImageBackground source={photo} style={[styles.hero, { height }]} imageStyle={{ opacity: 0.85 }}>{body}</ImageBackground>
  ) : (
    <View style={[styles.hero, { height, backgroundColor: '#0D0D0D' }]}>{body}</View>
  );
}

export function Tagline() {
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Text style={[type.overline, { letterSpacing: 3.2 }]}>{BRAND.slogan}</Text>
      <Text style={[type.small, { letterSpacing: 2.4, fontSize: 11 }]}>{BRAND.philosophy}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  word: { color: colors.white, fontSize: 30, fontWeight: '900', letterSpacing: 8 },
  word2: { color: colors.gold, fontSize: 13, fontWeight: '700', letterSpacing: 9.5, marginTop: 2 },
  hero: { width: '100%', overflow: 'hidden', borderRadius: 22, marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.border },
});
