import React, { useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type TextInputProps, type ViewStyle, type StyleProp,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { colors, radius, spacing, type } from '../theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, scroll = true, padded = true, edges = ['top'] as const }: {
  children: React.ReactNode; scroll?: boolean; padded?: boolean; edges?: readonly ('top' | 'bottom')[];
}) {
  const inner = padded ? { padding: spacing.lg, paddingBottom: spacing.xxxl + 56 } : undefined;
  return (
    <SafeAreaView style={styles.screen} edges={edges as any}>
      {scroll ? (
        <ScrollView contentContainerStyle={inner} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Header({ title, overline, back = true, right }: { title: string; overline?: string; back?: boolean; right?: React.ReactNode }) {
  return (
    <View style={styles.header}>
      {back ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.gold} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        {overline ? <Text style={type.overline}>{overline}</Text> : null}
        <Text style={type.title} numberOfLines={2}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

type BtnVariant = 'gold' | 'outline' | 'ghost' | 'danger';
export function Button({ label, onPress, variant = 'gold', icon, loading, disabled, style, small }: {
  label: string; onPress?: () => void; variant?: BtnVariant; icon?: IconName; loading?: boolean; disabled?: boolean;
  style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const isGold = variant === 'gold';
  const fg = isGold ? colors.black : variant === 'danger' ? colors.danger : colors.gold;
  const content = (
    <View style={[styles.btnInner, small && { paddingVertical: 10, paddingHorizontal: 14 }]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} style={{ marginRight: 8 }} /> : null}
          <Text style={[styles.btnText, { color: fg }, small && { fontSize: 12 }]}>{label.toUpperCase()}</Text>
        </>
      )}
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        variant === 'outline' && { borderWidth: 1, borderColor: colors.gold },
        variant === 'danger' && { borderWidth: 1, borderColor: colors.danger },
        (disabled || loading) && { opacity: 0.5 }, pressed && { opacity: 0.85, transform: [{ scale: 0.985 }] }, style,
      ]}
    >
      {isGold ? (
        <LinearGradient colors={['#DCC08A', colors.gold, '#A8854C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.md }}>
          {content}
        </LinearGradient>
      ) : content}
    </Pressable>
  );
}

export function Card({ children, style, onPress, highlight }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; highlight?: boolean }) {
  const s = [styles.card, highlight && { borderColor: colors.goldLine }, style];
  if (onPress) return <Pressable onPress={onPress} style={({ pressed }) => [s, pressed && { opacity: 0.85 }]}>{children}</Pressable>;
  return <View style={s}>{children}</View>;
}

export function SectionTitle({ overline, title, action }: { overline?: string; title: string; action?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.xl, marginBottom: spacing.md }}>
      <View style={{ flex: 1 }}>
        {overline ? <Text style={type.overline}>{overline}</Text> : null}
        <Text style={type.subtitle}>{title}</Text>
      </View>
      {action}
    </View>
  );
}

export function Field({ label, hint, error, reveal, ...props }: TextInputProps & { label: string; hint?: string; error?: string; /** Botón para ver la contraseña que se escribe. */ reveal?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      <TextInput
        placeholderTextColor={colors.textDim} selectionColor={colors.gold}
        {...props}
        secureTextEntry={props.secureTextEntry && !shown}
        style={[styles.input, props.multiline && { minHeight: 90, textAlignVertical: 'top' }, error ? { borderColor: colors.danger } : null, props.style]}
      />
      {reveal ? <Text accessibilityRole="button" onPress={() => setShown(!shown)} style={[type.small, { color: colors.gold, fontWeight: '800', paddingVertical: 8 }]}>{shown ? 'Ocultar contraseña' : 'Ver contraseña'}</Text> : null}
      {error ? <Text style={[type.small, { color: colors.danger, marginTop: 4 }]}>{error}</Text> : hint ? <Text style={[type.small, { marginTop: 4 }]}>{hint}</Text> : null}
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string;
}) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      {label ? <Text style={styles.label}>{label.toUpperCase()}</Text> : null}
      <View style={styles.segment}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onChange(o.value)}
              style={[styles.segmentItem, active && { backgroundColor: colors.gold }]}>
              <Text style={[styles.segmentText, active && { color: colors.black }]} numberOfLines={1}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { backgroundColor: colors.gold, borderColor: colors.gold }]}>
      <Text style={[styles.chipText, active && { color: colors.black }]}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone = 'gold' }: { label: string; tone?: 'gold' | 'success' | 'danger' | 'warning' | 'muted' }) {
  const c = { gold: colors.gold, success: colors.success, danger: colors.danger, warning: colors.warning, muted: colors.textMuted }[tone];
  return (
    <View style={[styles.badge, { borderColor: c }]}>
      <Text style={[styles.badgeText, { color: c }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

export function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <Text style={type.body}>{label}</Text>
        {hint ? <Text style={type.small}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.goldDeep, false: colors.border }} thumbColor={value ? colors.gold : '#888'} {...({ activeThumbColor: colors.gold } as object)} />
    </View>
  );
}

/** Control de volumen por segmentos (accesible, sin dependencias nativas extra). */
export function VolumeControl({ label, value, onChange, icon = 'volume-high' }: { label: string; value: number; onChange: (v: number) => void; icon?: IconName }) {
  const steps = 10;
  const level = Math.round(value * steps);
  return (
    <View style={{ marginVertical: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
        <Text style={styles.label}>{label.toUpperCase()}</Text>
        <Text style={[styles.label, { color: colors.gold }]}>{level * 10}%</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable accessibilityLabel={`Bajar ${label}`} hitSlop={10} onPress={() => onChange(Math.max(0, (level - 1) / steps))}>
          <Ionicons name="remove-circle-outline" size={26} color={colors.gold} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', gap: 4, height: 22, alignItems: 'flex-end' }}>
          {Array.from({ length: steps }, (_, i) => (
            <Pressable key={i} style={{ flex: 1, height: 8 + i * 1.4 }} onPress={() => onChange((i + 1) / steps)} accessibilityLabel={`${(i + 1) * 10}%`}>
              <View style={{ flex: 1, borderRadius: 2, backgroundColor: i < level ? colors.gold : colors.border }} />
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityLabel={`Subir ${label}`} hitSlop={10} onPress={() => onChange(Math.min(1, (level + 1) / steps))}>
          <Ionicons name={icon} size={24} color={colors.gold} />
        </Pressable>
      </View>
    </View>
  );
}

export function Stat({ label, value, icon }: { label: string; value: string | number; icon?: IconName }) {
  return (
    <View style={styles.stat}>
      {icon ? <Ionicons name={icon} size={18} color={colors.gold} /> : null}
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label.toUpperCase()}</Text>
    </View>
  );
}

export function Empty({ icon = 'sparkles-outline', title, text }: { icon?: IconName; title: string; text?: string }) {
  return (
    <View style={{ alignItems: 'center', padding: spacing.xl }}>
      <Ionicons name={icon} size={34} color={colors.goldDeep} />
      <Text style={[type.subtitle, { marginTop: spacing.sm, textAlign: 'center' }]}>{title}</Text>
      {text ? <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>{text}</Text> : null}
    </View>
  );
}

export function ListRow({ title, subtitle, subtitleLines = 2, right, icon, onPress }: { title: string; subtitle?: string; subtitleLines?: number; right?: React.ReactNode; icon?: IconName; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: colors.surfaceHigh }]}>
      {icon ? <View style={styles.iconWrap}><Ionicons name={icon} size={18} color={colors.gold} /></View> : null}
      <View style={{ flex: 1 }}>
        <Text style={[type.body, { fontWeight: '600' }]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={type.small} numberOfLines={subtitleLines}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textDim} /> : null)}
    </Pressable>
  );
}

export const Divider = () => <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing.md }} />;
export const GoldRule = () => <LinearGradient colors={['transparent', colors.gold, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 1, marginVertical: spacing.lg }} />;

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.black },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg, gap: spacing.md },
  backBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  btn: { borderRadius: radius.md, overflow: 'hidden' },
  btnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, paddingHorizontal: 20 },
  btnText: { fontWeight: '800', letterSpacing: 2, fontSize: 14 },
  card: { backgroundColor: colors.graphite, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md },
  label: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1.6, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, color: colors.white, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15 },
  segment: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 3 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: radius.sm + 2, alignItems: 'center' },
  segmentText: { color: colors.textMuted, fontWeight: '700', fontSize: 12, letterSpacing: 0.8 },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, marginBottom: 8 },
  chipText: { color: colors.white, fontSize: 13, fontWeight: '600' },
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
  stat: { flex: 1, backgroundColor: colors.graphite, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 4 },
  statValue: { color: colors.white, fontSize: 24, fontWeight: '800' },
  statLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  iconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
});
