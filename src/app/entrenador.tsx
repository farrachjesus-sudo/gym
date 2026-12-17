import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, TextInput, View, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Logo } from '../components/brand';
import { Card, Empty, Header, Screen } from '../components/ui';
import { attempt } from '../components/feedback';
import { withRole } from '../components/guards';
import { useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { BRAND, colors, radius, spacing, type } from '../theme';
import { fmtDateTime } from '../utils/dates';

function MiEntrenador() {
  const me = useMe();
  const db = useDb();
  const coach = db.users.find((u) => u.role === 'admin');
  const msgs = api.scoped.messages(db, me).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const [text, setText] = useState('');
  const unreadIds = msgs.filter((m) => !m.readBy.includes(me.id)).map((m) => m.id);
  const unreadKey = unreadIds.join(',');
  useEffect(() => { if (unreadKey) api.markRead(me, unreadKey.split(',')); }, [unreadKey, me]);

  const send = async () => {
    if (!coach) return;
    if (await attempt(() => api.sendMessage(me, coach.id, text))) setText('');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.black }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll={false}>
        <Header overline="MI ENTRENADOR" title={coach?.name ?? 'Entrenador'} />
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Logo size={44} />
          <Text style={[type.small, { flex: 1, fontStyle: 'italic', color: '#DADADA' }]}>“{BRAND.motto}”</Text>
        </Card>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: spacing.md }}>
          {msgs.length ? msgs.map((m) => {
            const mine = m.fromId === me.id;
            return (
              <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', marginBottom: spacing.sm }}>
                <View style={{ backgroundColor: mine ? colors.gold : colors.graphite, borderRadius: radius.lg, padding: 12, borderWidth: mine ? 0 : 1, borderColor: colors.border }}>
                  {m.toId === 'all' ? <Text style={[type.overline, { fontSize: 9 }]}>COMUNICADO</Text> : null}
                  <Text style={{ color: mine ? colors.black : colors.white, fontSize: 15 }}>{m.body}</Text>
                </View>
                <Text style={[type.small, { fontSize: 10, alignSelf: mine ? 'flex-end' : 'flex-start' }]}>{fmtDateTime(m.createdAt)}</Text>
              </View>
            );
          }) : <Empty icon="chatbubbles-outline" title="Sin mensajes" text="Escríbele a tu entrenador cuando lo necesites." />}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <TextInput value={text} onChangeText={setText} placeholder="Escribe un mensaje…" placeholderTextColor={colors.textDim} multiline
            style={{ flex: 1, backgroundColor: colors.surface, color: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 12, maxHeight: 120 }} />
          <Pressable onPress={send} accessibilityLabel="Enviar" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="send" size={20} color={colors.black} />
          </Pressable>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
export default withRole('client', MiEntrenador);
