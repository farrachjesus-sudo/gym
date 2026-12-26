import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, Chip, Header, ListRow, Screen } from '../../components/ui';
import { useDb } from '../../data/store';
import { AREA_LABEL, type Area } from '../../domain/models';
import { officialVideo } from '../../domain/videos';
import { colors, spacing, type } from '../../theme';

type Filter = 'todos' | 'faltan' | 'revision' | 'aprobado' | 'publicado';
const FILTERS: { id: Filter; label: string }[] = [{ id: 'todos', label: 'Todos' }, { id: 'faltan', label: 'Por grabar' }, { id: 'revision', label: 'En revisión' }, { id: 'aprobado', label: 'Aprobados' }, { id: 'publicado', label: 'Publicados' }];

/** Repositorio audiovisual oficial: qué ejercicios tienen video y en qué estado está. */
export default function Videos() {
  const db = useDb();
  const [filter, setFilter] = useState<Filter>('todos');
  const all = db.exerciseVideos ?? [];
  const rows = db.exercises.map((e) => {
    const vs = all.filter((v) => v.exerciseId === e.id);
    return { e, live: officialVideo(all, e.id), review: vs.some((v) => v.status === 'revision'), approved: vs.some((v) => v.status === 'aprobado'), any: vs.length > 0 };
  });
  const is = (r: (typeof rows)[number], f: Filter) => f === 'todos' || (f === 'faltan' ? !r.any : f === 'revision' ? r.review : f === 'aprobado' ? r.approved : !!r.live);
  const live = rows.filter((r) => r.live).length;
  return (
    <Screen>
      <Header overline="PRODUCCIÓN PROPIA" title="Videos de técnica" />
      <Card highlight>
        <Text style={type.subtitle}>{live} de {rows.length} ejercicios publicados</Text>
        <View style={{ height: 6, backgroundColor: colors.black, borderRadius: 3, marginVertical: spacing.sm, overflow: 'hidden' }}>
          <View style={{ height: 6, width: `${rows.length ? (live / rows.length) * 100 : 0}%`, backgroundColor: colors.gold }} />
        </View>
        <Text style={type.small}>Espacio usado: {(all.reduce((s, v) => s + v.sizeBytes, 0) / 1048576).toFixed(0)} MB. Tus clientes solo ven los publicados.</Text>
      </Card>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        {FILTERS.map((f) => <Chip key={f.id} label={`${f.label} (${rows.filter((r) => is(r, f.id)).length})`} active={f.id === filter} onPress={() => setFilter(f.id)} />)}
      </ScrollView>
      {(Object.keys(AREA_LABEL) as Area[]).map((area) => {
        const list = rows.filter((r) => r.e.area === area && is(r, filter));
        return list.length ? (
          <View key={area} style={{ marginBottom: spacing.md }}>
            <Text style={type.overline}>{AREA_LABEL[area].toUpperCase()}</Text>
            {list.map((r) => (
              <ListRow key={r.e.id} title={r.e.name} subtitle={r.e.category} onPress={() => router.push(`/admin/video/${r.e.id}`)}
                right={r.review ? <Badge label="En revisión" tone="warning" /> : r.live ? <Badge label="Publicado" tone="success" /> : r.approved ? <Badge label="Aprobado" /> : r.any ? <Badge label="Retirado" tone="muted" /> : <Badge label="Por grabar" tone="muted" />} />
            ))}
          </View>
        ) : null;
      })}
    </Screen>
  );
}
