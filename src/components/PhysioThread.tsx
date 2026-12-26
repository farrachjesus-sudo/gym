import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { attempt } from './feedback';
import * as api from '../data/api';
import { colors, radius, spacing, type } from '../theme';
import { fmtDateTime } from '../utils/dates';

/** Lee la conversación al abrir y cada 8 segundos mientras la pantalla está a la vista. */
export function usePhysioChat(clientId: string, side: 'client' | 'physio') {
  const [msgs, setMsgs] = useState<api.PhysioMessage[] | null>(null);
  const reload = useCallback(async () => {
    const list = await api.physioChat(clientId);
    setMsgs(list);
    if (list.some((m) => m.sender !== side && !m.read)) api.physioMarkRead(side === 'physio' ? clientId : undefined).catch(() => {});
  }, [clientId, side]);
  useEffect(() => {
    const tick = () => { if (AppState.currentState !== 'background') reload().catch(() => setMsgs((m) => m ?? [])); };
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 8000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [reload]);
  return { msgs, reload };
}

export function PhysioThread({ header, msgs, side, clientId, reload, footer }: {
  header: React.ReactNode; msgs: api.PhysioMessage[]; side: 'client' | 'physio'; clientId?: string; reload: () => Promise<void>; footer?: React.ReactNode;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 80); return () => clearTimeout(t); }, [msgs.length]);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await attempt(async () => { await api.physioSend(text, clientId); await reload(); })) setText('');
    setBusy(false);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.black }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>{header}</View>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: spacing.lg }}>
          {msgs.map((m) => {
            const mine = m.sender === side;
            return (
              <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', marginBottom: spacing.sm }}>
                <View style={{ backgroundColor: mine ? colors.gold : colors.graphite, borderRadius: radius.lg, padding: 12, borderWidth: mine ? 0 : 1, borderColor: colors.border }}>
                  <Text selectable style={{ color: mine ? colors.black : colors.white, fontSize: 15, lineHeight: 21 }}>{m.body}</Text>
                </View>
                <Text style={[type.small, { fontSize: 10, alignSelf: mine ? 'flex-end' : 'flex-start' }]}>{fmtDateTime(m.createdAt)}</Text>
              </View>
            );
          })}
          {footer}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
          <TextInput value={text} onChangeText={setText} placeholder="Escribe un mensaje…" placeholderTextColor={colors.textDim} multiline maxLength={2000}
            style={{ flex: 1, color: colors.white, backgroundColor: colors.graphite, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: 15, maxHeight: 120 }} />
          <Pressable onPress={send} disabled={busy} accessibilityRole="button" accessibilityLabel="Enviar" style={{ backgroundColor: colors.gold, borderRadius: radius.md, paddingHorizontal: 14, justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
            <Ionicons name="send" size={18} color={colors.black} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
