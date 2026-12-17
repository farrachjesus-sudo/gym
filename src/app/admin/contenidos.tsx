import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Card, Empty, Field, Header, Screen, SectionTitle, ToggleRow } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import type { ContentPost } from '../../domain/models';
import { spacing, type } from '../../theme';
import { fmtDate } from '../../utils/dates';

/** Novedades y consejos que ven los clientes en su inicio. */
export default function Contenidos() {
  const me = useMe();
  const db = useDb();
  const [edit, setEdit] = useState<ContentPost | null>(null);
  return (
    <Screen>
      <Header overline="ACTUALIZAR CONTENIDOS" title="Publicaciones" />
      <Button variant="outline" icon="barbell-outline" label="Biblioteca de ejercicios" onPress={() => router.push('/admin/ejercicios')} style={{ marginBottom: spacing.sm }} />
      {edit ? (
        <Card highlight>
          <Field label="Título" value={edit.title} onChangeText={(v) => setEdit({ ...edit, title: v })} />
          <Field label="Contenido" value={edit.body} onChangeText={(v) => setEdit({ ...edit, body: v })} multiline />
          <ToggleRow label="Publicado" hint="Visible para los clientes" value={edit.published} onChange={(v) => setEdit({ ...edit, published: v })} />
          <Button label="Guardar" onPress={async () => { if (await attempt(() => api.upsertPost(me, edit))) setEdit(null); }} />
          <Button variant="ghost" label="Cancelar" onPress={() => setEdit(null)} />
        </Card>
      ) : (
        <Button icon="add" label="Nueva publicación" onPress={() => setEdit({ id: api.newId(), title: '', body: '', area: 'general', published: true, createdAt: new Date().toISOString() })} />
      )}
      <SectionTitle title="Publicaciones" />
      {db.posts.length ? db.posts.map((p) => (
        <Card key={p.id} onPress={() => setEdit(p)}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[type.subtitle, { flex: 1 }]}>{p.title}</Text>
            <Badge label={p.published ? 'Publicada' : 'Borrador'} tone={p.published ? 'success' : 'muted'} />
          </View>
          <Text style={type.small} numberOfLines={2}>{p.body}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={type.small}>{fmtDate(p.createdAt)}</Text>
            <Button small variant="ghost" label="Eliminar" onPress={async () => { if (await confirm('Eliminar', '¿Eliminar publicación?', 'Eliminar', true)) attempt(() => api.deletePost(me, p.id)); }} />
          </View>
        </Card>
      )) : <Empty icon="newspaper-outline" title="Sin publicaciones" />}
    </Screen>
  );
}
