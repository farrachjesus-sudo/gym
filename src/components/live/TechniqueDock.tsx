import React, { memo, useEffect } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Exercise } from '../../domain/models';
import type { DockAction, DockState, DockTab } from '../../domain/technique';
import { parseVideoLink } from '../../domain/video';
import { AudioEngine } from '../../services/audio/AudioEngine';
import { colors, radius, spacing, type } from '../../theme';
import { Button } from '../ui';
import { FilePlayer } from './FilePlayer';
import { YouTubePlayer } from './YouTubePlayer';

export interface DockItem { label: string; exercise?: Exercise }

/** El video se crea aquí y solo existe mientras el panel está abierto o minimizado. */
const Media = memo(function Media({ url, compact }: { url?: string; compact: boolean }) {
  const v = url ? parseVideoLink(url) : null;
  if (v?.kind === 'youtube') return <YouTubePlayer key={v.id} id={v.id} />;
  if (v?.kind === 'file') return <FilePlayer key={v.url} url={v.url} compact={compact} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: compact ? 0 : spacing.md, gap: 6 }}>
      <Ionicons name="videocam-outline" size={compact ? 22 : 30} color={colors.gold} />
      {compact ? null : v
        ? <Button small variant="outline" label="Abrir demostración" onPress={() => Linking.openURL(v.url)} />
        : <Text style={[type.small, { textAlign: 'center' }]}>Este ejercicio aún no tiene video.</Text>}
    </View>
  );
});

function IconBtn({ icon, label, onPress }: { icon: 'close' | 'chevron-up'; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={26} color={colors.gold} />
    </Pressable>
  );
}

/**
 * Panel VER TÉCNICA. Está memorizado y solo recibe el ejercicio y su propio estado: no se vuelve a pintar con cada
 * refresco del cronómetro y no tiene forma de modificarlo.
 */
export const TechniqueDock = memo(function TechniqueDock({ state, dispatch, current, next }: {
  state: DockState; dispatch: (a: DockAction) => void; current: DockItem; next?: DockItem;
}) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const visible = state.view !== 'closed';
  const open = state.view === 'open';

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { dispatch({ type: 'close' }); return true; });
    return () => sub.remove();
  }, [open, dispatch]);
  // Si el sonido del video interrumpió la música, vuelve al cerrar.
  useEffect(() => { if (visible) return () => AudioEngine.resumeIfWanted(); }, [visible]);

  if (!visible) return null;
  const showNext = state.tab === 'next' && !!next;
  const item = showNext ? next : current;
  const e = item.exercise;
  const tab = (id: DockTab, title: string, it: DockItem) => {
    const on = (showNext ? 'next' : 'current') === id;
    return (
      <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${title}: ${it.label}`} onPress={() => dispatch({ type: 'tab', tab: id })}
        style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 12, borderBottomWidth: 2, borderColor: on ? colors.gold : colors.border }}>
        <Text style={[type.overline, !on && { color: colors.textMuted }]}>{title}</Text>
        <Text style={[type.small, { color: on ? colors.white : colors.textMuted, fontWeight: '700' }]} numberOfLines={1}>{it.label}</Text>
      </Pressable>
    );
  };

  return (
    <View testID="panel-tecnica" style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.gold, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, overflow: 'hidden', paddingBottom: insets.bottom, height: open ? height * 0.56 : undefined }}>
      {open ? <View style={{ flexDirection: 'row' }}>{tab('current', 'AHORA', current)}{next ? tab('next', 'SIGUIENTE', next) : null}</View> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View pointerEvents={open ? 'auto' : 'none'} style={open ? { width: '100%', height: Math.min(width * 9 / 16, height * 0.25), backgroundColor: '#000' } : { width: 112, height: 63, backgroundColor: '#000' }}>
          <Media url={e?.demoUrl} compact={!open} />
        </View>
        {open ? null : (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Ampliar técnica" onPress={() => dispatch({ type: 'open' })} style={{ flex: 1, paddingHorizontal: 12 }}>
              <Text style={type.overline}>TÉCNICA</Text>
              <Text style={[type.body, { fontWeight: '700' }]} numberOfLines={1}>{e?.name ?? item.label}</Text>
            </Pressable>
            <IconBtn icon="chevron-up" label="Ampliar video" onPress={() => dispatch({ type: 'open' })} />
            <IconBtn icon="close" label="Cerrar técnica" onPress={() => dispatch({ type: 'close' })} />
          </>
        )}
      </View>
      {open ? (
        <ScrollView key={e?.id ?? item.label} style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.md }}>
          <Text style={[type.subtitle, { marginBottom: 6 }]}>{e?.name ?? item.label}</Text>
          {e ? (
            <>
              {e.instructions.map((s, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10, marginBottom: 6 }}>
                  <Text style={{ color: colors.gold, fontWeight: '900', width: 16 }}>{i + 1}</Text>
                  <Text style={[type.body, { flex: 1 }]}>{s}</Text>
                </View>
              ))}
              {e.safety.map((s, i) => (
                <View key={`s${i}`} style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <Ionicons name="shield-checkmark" size={16} color={colors.gold} />
                  <Text style={[type.small, { flex: 1 }]}>{s}</Text>
                </View>
              ))}
            </>
          ) : <Text style={type.small}>Este ejercicio no está en la biblioteca, por eso no tiene técnica guardada.</Text>}
        </ScrollView>
      ) : null}
      {open ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>
          <Button small variant="outline" icon="chevron-down" label="Minimizar" style={{ flex: 1 }} onPress={() => dispatch({ type: 'minimize' })} />
          <Button small variant="outline" icon="close" label="Cerrar" style={{ flex: 1 }} onPress={() => dispatch({ type: 'close' })} />
        </View>
      ) : null}
    </View>
  );
});
