import React, { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { withRole } from '../components/guards';
import { Badge, Card, Chip, Empty, Field, Header, ListRow, Screen } from '../components/ui';
import { GLOSSARY } from '../data/glossary';
import { useDb } from '../data/store';
import { AREA_LABEL, type Area } from '../domain/models';
import { officialVideo } from '../domain/videos';
import { spacing, type } from '../theme';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
type Tab = Area | 'todos' | 'palabras';

/** Cómo se hace cada ejercicio, paso a paso, y qué significa cada palabra. */
function Aprende() {
  const db = useDb();
  const { ver } = useLocalSearchParams<{ ver?: Tab }>();
  const [tab, setTab] = useState<Tab>(ver ?? 'todos');
  const [q, setQ] = useState('');
  const list = db.exercises.filter((e) => (tab === 'todos' || e.area === tab) && plain(`${e.name} ${e.category} ${e.muscles}`).includes(plain(q.trim())))
    .sort((a, b) => (officialVideo(db.exerciseVideos, b.id) ? 1 : 0) - (officialVideo(db.exerciseVideos, a.id) ? 1 : 0) || a.name.localeCompare(b.name));
  return (
    <Screen>
      <Header overline="APRENDE" title={tab === 'palabras' ? 'Qué significa' : 'Cómo se hace'} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        <Chip label="Todos" active={tab === 'todos'} onPress={() => setTab('todos')} />
        {(Object.keys(AREA_LABEL) as Area[]).map((a) => <Chip key={a} label={AREA_LABEL[a]} active={tab === a} onPress={() => setTab(a)} />)}
        <Chip label="Palabras" active={tab === 'palabras'} onPress={() => setTab('palabras')} />
      </ScrollView>
      {tab === 'palabras' ? GLOSSARY.map((g) => (
        <Card key={g.w}><Text style={type.subtitle}>{g.w}</Text><Text style={[type.body, { marginTop: 4 }]}>{g.d}</Text></Card>
      )) : (
        <>
          <Field label="Buscar ejercicio" value={q} onChangeText={setQ} placeholder="Ej.: sentadilla, brazos, jab" />
          {list.length ? list.map((e) => (
            <ListRow key={e.id} title={e.name} subtitle={`${e.instructions.length} pasos · ${e.muscles}`} onPress={() => router.push(`/ejercicio/${e.id}`)}
              right={officialVideo(db.exerciseVideos, e.id) ? <Badge label="Video" /> : <Badge label={e.level} tone="muted" />} />
          )) : <Empty icon="search-outline" title="No encontramos ese ejercicio" text="Prueba con otra palabra." />}
        </>
      )}
    </Screen>
  );
}
export default withRole('any', Aprende);
