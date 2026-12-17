import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Empty, SectionTitle, Screen, ListRow } from '../../components/ui';
import { MusicPlayer } from '../../components/MusicPlayer';
import { useMe } from '../../context/AuthContext';
import { scoped } from '../../data/api';
import { useDb } from '../../data/store';
import { AREA_LABEL } from '../../domain/models';
import { spacing, type } from '../../theme';
import { fmtDate } from '../../utils/dates';

/** "Mi entrenamiento": rutina del día, cronómetro y música. */
export default function MiEntrenamiento() {
  const me = useMe();
  const db = useDb();
  const routines = scoped.routines(db, me);
  const logs = scoped.logs(db, me).sort((a, b) => b.date.localeCompare(a.date));
  // Sugerencia: la rutina asignada que hace más tiempo no se entrena.
  const lastDone = (id: string) => logs.find((l) => l.routineId === id)?.date ?? '';
  const today = [...routines].sort((a, b) => lastDone(a.id).localeCompare(lastDone(b.id)))[0];

  return (
    <Screen>
      <Text style={type.overline}>MI ENTRENAMIENTO</Text>
      <Text style={[type.title, { marginBottom: spacing.lg }]}>Hoy</Text>

      {today ? (
        <Card highlight>
          <Text style={type.overline}>{AREA_LABEL[today.area].toUpperCase()}</Text>
          <Text style={[type.title, { fontSize: 20, marginTop: 4 }]}>{today.name}</Text>
          <Text style={[type.small, { marginBottom: spacing.md }]}>{today.items.length} ejercicios · {today.description}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button style={{ flex: 1 }} label="Comenzar" icon="play" onPress={() => router.push(`/rutina/${today.id}`)} />
            <Button style={{ flex: 1 }} variant="outline" label="Cronómetro" icon="timer-outline"
              onPress={() => router.push({ pathname: '/cronometro', params: today.timerPresetId ? { preset: today.timerPresetId } : {} })} />
          </View>
        </Card>
      ) : (
        <Card><Empty icon="barbell-outline" title="Sin rutina asignada" text="Mientras tanto, puedes usar el cronómetro de intervalos." />
          <Button label="Abrir cronómetro" icon="timer-outline" onPress={() => router.push('/cronometro')} /></Card>
      )}

      <MusicPlayer compact />
      <Button variant="ghost" label="Preferencias de música y sonido" onPress={() => router.push('/musica')} />

      <SectionTitle overline="HISTORIAL" title="Entrenamientos completados" action={<Button small variant="ghost" label="Rutinas" onPress={() => router.push('/rutinas')} />} />
      {logs.length ? logs.slice(0, 8).map((l) => (
        <ListRow key={l.id} icon="checkmark-circle-outline" title={l.title}
          subtitle={`${fmtDate(l.date)} · ${l.entries.reduce((s, e) => s + e.sets.length, 0)} series${l.durationSec ? ` · ${Math.round(l.durationSec / 60)} min` : ''}${l.rpe ? ` · RPE ${l.rpe}` : ''}`} />
      )) : <Empty title="Aún no hay registros" text="Completa tu primera rutina para verla aquí." />}
    </Screen>
  );
}
