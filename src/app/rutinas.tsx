import React from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Empty, Header, Screen } from '../components/ui';
import { withRole } from '../components/guards';
import { useMe } from '../context/AuthContext';
import { scoped } from '../data/api';
import { useDb } from '../data/store';
import { AREA_LABEL } from '../domain/models';
import { type } from '../theme';

function Rutinas() {
  const me = useMe();
  const db = useDb();
  const routines = scoped.routines(db, me);
  return (
    <Screen>
      <Header overline="ASIGNADAS POR TU COACH" title="Mis rutinas" />
      {routines.length ? routines.map((r) => (
        <Card key={r.id} onPress={() => router.push(`/rutina/${r.id}`)}>
          <Text style={type.overline}>{AREA_LABEL[r.area].toUpperCase()}</Text>
          <Text style={[type.subtitle, { marginTop: 4 }]}>{r.name}</Text>
          <Text style={type.small}>{r.items.length} ejercicios · {r.description}</Text>
        </Card>
      )) : <Empty icon="list-outline" title="Sin rutinas asignadas" text="Tu entrenador te asignará rutinas adaptadas a tus objetivos." />}
      <Button variant="outline" icon="flash-outline" label="Elegir qué practicar" onPress={() => router.push('/entrenamiento')} />
    </Screen>
  );
}
export default withRole('client', Rutinas);
