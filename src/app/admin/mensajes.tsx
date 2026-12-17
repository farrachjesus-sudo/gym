import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, Empty, Field, Header, Screen } from '../../components/ui';
import { attempt } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { colors, radius, spacing, type } from '../../theme';
import { fmtDateTime } from '../../utils/dates';

export default function Mensajes() {
  const me = useMe();
  const db = useDb();
  const clients = db.users.filter((u) => u.role === 'client');
  const unreadFrom = (id: string) => db.messages.filter((m) => m.fromId === id && m.toId === me.id && !m.readBy.includes(me.id)).length;
  const [to, setTo] = useState<string>('all');
  const [text, setText] = useState('');
  const thread = db.messages
    .filter((m) => (to === 'all' ? m.toId === 'all' : (m.fromId === to && m.toId === me.id) || (m.fromId === me.id && m.toId === to)))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const unreadIds = thread.filter((m) => !m.readBy.includes(me.id)).map((m) => m.id);
  const unreadKey = unreadIds.join(',');
  useEffect(() => { if (unreadKey) api.markRead(me, unreadKey.split(',')); }, [unreadKey, me]);

  return (
    <Screen>
      <Header overline="COMUNICACIÓN" title="Mensajes" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        <Chip label="Comunicado a todos" active={to === 'all'} onPress={() => setTo('all')} />
        {clients.map((c) => <Chip key={c.id} label={`${c.name}${unreadFrom(c.id) ? ` (${unreadFrom(c.id)})` : ''}`} active={to === c.id} onPress={() => setTo(c.id)} />)}
      </ScrollView>
      <Card>
        {thread.length ? thread.map((m) => {
          const mine = m.fromId === me.id;
          return (
            <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', marginBottom: spacing.sm }}>
              <View style={{ backgroundColor: mine ? colors.gold : colors.surfaceHigh, borderRadius: radius.md, padding: 10 }}>
                <Text style={{ color: mine ? colors.black : colors.white }}>{m.body}</Text>
              </View>
              <Text style={[type.small, { fontSize: 10, alignSelf: mine ? 'flex-end' : 'flex-start' }]}>{fmtDateTime(m.createdAt)}</Text>
            </View>
          );
        }) : <Empty icon="chatbubbles-outline" title="Sin mensajes" />}
      </Card>
      <Field label={to === 'all' ? 'Comunicado para todos los clientes' : 'Mensaje'} value={text} onChangeText={setText} multiline />
      <Button icon="send" label="Enviar" onPress={async () => { if (await attempt(() => api.sendMessage(me, to, text))) setText(''); }} />
    </Screen>
  );
}
