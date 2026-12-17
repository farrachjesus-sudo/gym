import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Hero } from '../../components/brand';
import { Badge, Chip, Header, ListRow, Screen } from '../../components/ui';
import { withRole } from '../../components/guards';
import { useDb } from '../../data/store';
import { AREA_LABEL, type Area } from '../../domain/models';
import { spacing } from '../../theme';

const INTRO: Record<Area, string> = {
  boxeo: 'Técnica antes que intensidad. Fundamentos del boxeo para desarrollar coordinación, potencia y control.',
  fuerza: 'Trabajo multiarticular con barras y mancuernas para un cuerpo más fuerte y resistente.',
  preparacion: 'Resistencia, velocidad, agilidad, coordinación y estabilidad: la base del rendimiento.',
  funcional: 'HIIT, circuitos, intervalos y movilidad para un acondicionamiento completo.',
};

function AreaScreen() {
  const { area } = useLocalSearchParams<{ area: Area }>();
  const db = useDb();
  const a: Area = (['boxeo', 'fuerza', 'preparacion', 'funcional'] as Area[]).includes(area) ? area : 'boxeo';
  const list = db.exercises.filter((e) => e.area === a);
  const cats = [...new Set(list.map((e) => e.category))];
  const [cat, setCat] = useState<string | null>(null);
  return (
    <Screen>
      <Header overline="BIBLIOTECA TÉCNICA" title={AREA_LABEL[a]} />
      <Hero slot={a} height={170} subtitle={INTRO[a]} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        <Chip label="Todo" active={!cat} onPress={() => setCat(null)} />
        {cats.map((c) => <Chip key={c} label={c} active={cat === c} onPress={() => setCat(c)} />)}
      </ScrollView>
      {list.filter((e) => !cat || e.category === cat).map((e) => (
        <ListRow key={e.id} title={e.name} subtitle={`${e.category} · ${e.equipment}`} onPress={() => router.push(`/ejercicio/${e.id}`)}
          right={<View style={{ alignItems: 'flex-end' }}><Badge label={e.level} tone="muted" /></View>} />
      ))}
      <Text style={{ height: spacing.xl }} />
    </Screen>
  );
}
export default withRole('any', AreaScreen);
