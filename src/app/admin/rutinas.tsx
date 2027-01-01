import React, { useState } from 'react';
import { router } from 'expo-router';
import { Button, Empty, Header, ListRow, Screen, SectionTitle, Segmented } from '../../components/ui';
import { guidedId, guidedRoutine, LEVEL_LABEL, LEVELS, THEMES, type GuidedLevel } from '../../data/guided';
import { useDb } from '../../data/store';
import { AREA_LABEL } from '../../domain/models';
import { spacing } from '../../theme';

export default function Rutinas() {
  const db = useDb();
  const [level, setLevel] = useState<GuidedLevel>('inicial');
  return (
    <Screen>
      <Header overline="ENTRENAMIENTO PERSONALIZADO" title="Rutinas" />
      <Button icon="add" label="Crear rutina" onPress={() => router.push('/admin/rutina/nueva')} style={{ marginBottom: spacing.md }} />
      {db.routines.length ? db.routines.map((r) => (
        <ListRow key={r.id} icon="list-outline" title={r.name}
          subtitle={`${AREA_LABEL[r.area]} · ${r.items.length} ejercicios · ${r.clientIds.length ? `${r.clientIds.length} cliente(s)` : 'plantilla sin asignar'}`}
          onPress={() => router.push(`/admin/rutina/${r.id}`)} />
      )) : <Empty title="Sin rutinas" />}
      <SectionTitle overline="LAS ELIGE EL CLIENTE" title="Rutinas listas" />
      <Segmented<GuidedLevel> value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} />
      {THEMES.map((t) => {
        const r = guidedRoutine(guidedId(t.id, level), db.exercises);
        return r ? <ListRow key={r.id} icon="flash-outline" title={r.name} subtitle={`${r.items.length} ejercicios · toca para verla, cambiarla y asignarla`}
          onPress={() => router.push({ pathname: '/admin/rutina/[id]', params: { id: 'nueva', base: r.id } })} /> : null;
      })}
    </Screen>
  );
}
