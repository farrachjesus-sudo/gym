import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { colors } from '../theme';
import type { PhaseKind } from '../domain/timerEngine';

const PHASE_COLOR: Record<PhaseKind, string> = { prep: colors.white, work: colors.gold, rest: '#8FA7B8' };

export function CircularTimer({ size = 300, progress, label, time, caption, kind }: {
  size?: number; progress: number; label: string; time: string; caption: string; kind: PhaseKind | null;
}) {
  const small = size < 220;
  const stroke = small ? 7 : 12;
  const r = (size - stroke) / 2 - 8;
  const c = 2 * Math.PI * r;
  const remaining = Math.max(0, Math.min(1, 1 - progress));
  const tint = kind ? PHASE_COLOR[kind] : colors.gold;
  const ticks = 60;
  const ringId = `ring${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible accessibilityRole="timer" accessibilityLabel={`${label}, ${time}, ${caption}`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={ringId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#E9D3A4" />
            <Stop offset="1" stopColor={kind === 'rest' ? '#5E7686' : '#8E7344'} />
          </LinearGradient>
        </Defs>
        {Array.from({ length: ticks }, (_, i) => {
          const a = (i / ticks) * Math.PI * 2 - Math.PI / 2;
          const R1 = size / 2 - 2, R2 = size / 2 - (i % 5 === 0 ? 9 : 5);
          return (
            <Circle key={i} cx={size / 2 + Math.cos(a) * ((R1 + R2) / 2)} cy={size / 2 + Math.sin(a) * ((R1 + R2) / 2)}
              r={i % 5 === 0 ? 1.4 : 0.8} fill={i / ticks < 1 - remaining ? colors.textDim : colors.goldLine} />
          );
        })}
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.graphite} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2} cy={size / 2} r={r} stroke={kind === 'work' ? `url(#${ringId})` : tint} strokeWidth={stroke} fill="none"
          strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - remaining)} strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={{ color: tint, fontSize: small ? 11 : 15, fontWeight: '800', letterSpacing: small ? 2 : 5 }}>{label}</Text>
      <Text style={{ color: colors.white, fontSize: size * 0.25, fontWeight: '200', fontVariant: ['tabular-nums'], letterSpacing: 1 }}>{time}</Text>
      <Text style={{ color: colors.textMuted, fontSize: small ? 10 : 13, fontWeight: '700', letterSpacing: small ? 1 : 3 }}>{caption}</Text>
    </View>
  );
}
