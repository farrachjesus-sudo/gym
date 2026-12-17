import React from 'react';
import { router } from 'expo-router';
import { Button, Empty, Header, ListRow, Screen } from '../../components/ui';
import { useDb } from '../../data/store';
import { AREA_LABEL } from '../../domain/models';
import { spacing } from '../../theme';

export default function Rutinas() {
  const db = useDb();
  return (
    <Screen>
      <Header overline="ENTRENAMIENTO PERSONALIZADO" title="Rutinas" />
      <Button icon="add" label="Crear rutina" onPress={() => router.push('/admin/rutina/nueva')} style={{ marginBottom: spacing.md }} />
      {db.routines.length ? db.routines.map((r) => (
        <ListRow key={r.id} icon="list-outline" title={r.name}
          subtitle={`${AREA_LABEL[r.area]} · ${r.items.length} ejercicios · ${r.clientIds.length ? `${r.clientIds.length} cliente(s)` : 'plantilla sin asignar'}`}
          onPress={() => router.push(`/admin/rutina/${r.id}`)} />
      )) : <Empty title="Sin rutinas" />}
    </Screen>
  );
}
