import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Empty, SectionTitle, Screen, ListRow } from '../../components/ui';
import { PracticePicker } from '../../components/PracticePicker';
import { MusicPlayer } from '../../components/MusicPlayer';
import { useMe } from '../../context/AuthContext';
import { scoped } from '../../data/api';
import { useDb } from '../../data/store';
import { AREA_LABEL, type Area } from '../../domain/models';
import { officialVideo } from '../../domain/videos';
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
        <Card><Empty icon="barbell-outline" title="Sin rutina asignada" text="Elige abajo qué quieres practicar o usa el cronómetro." />
          <Button label="Abrir cronómetro" icon="timer-outline" onPress={() => router.push('/cronometro')} /></Card>
      )}

      <PracticePicker />

      <SectionTitle overline="TUTORIALES" title="Cómo se hace cada ejercicio" />
      {today?.items.length ? (
        <Card>
          <Text style={[type.small, { marginBottom: spacing.sm }]}>De tu rutina de hoy. Toca uno para ver los pasos y los cuidados.</Text>
          {today.items.map((it, i) => { const e = db.exercises.find((x) => x.id === it.exerciseId); return e ? (
            <ListRow key={i} icon={officialVideo(db.exerciseVideos, e.id) ? 'videocam-outline' : 'footsteps-outline'} title={e.name}
              subtitle={officialVideo(db.exerciseVideos, e.id) ? 'Video y pasos' : `${e.instructions.length} pasos`} onPress={() => router.push(`/ejercicio/${e.id}`)} />
          ) : null; })}
        </Card>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md }}>
        {(Object.keys(AREA_LABEL) as Area[]).map((a) => <Button key={a} small variant="outline" style={{ flexGrow: 1, flexBasis: '46%' }} label={AREA_LABEL[a]} onPress={() => router.push({ pathname: '/aprende', params: { ver: a } })} />)}
      </View>
      <ListRow icon="search-outline" title="Buscar un ejercicio" subtitle={`${db.exercises.length} ejercicios explicados paso a paso`} onPress={() => router.push('/aprende')} />
      <ListRow icon="help-circle-outline" title="¿Qué significa…?" subtitle="Serie, repetición, carga, esfuerzo, HIIT" onPress={() => router.push({ pathname: '/aprende', params: { ver: 'palabras' } })} />

      <SectionTitle overline="MÚSICA" title="Para entrenar" />
      <MusicPlayer compact />
      <Button variant="ghost" label="Preferencias de música y sonido" onPress={() => router.push('/musica')} />

      <SectionTitle overline="HISTORIAL" title="Entrenamientos completados" action={<Button small variant="ghost" label="Rutinas" onPress={() => router.push('/rutinas')} />} />
      {logs.length ? logs.slice(0, 8).map((l) => (
        <ListRow key={l.id} icon="checkmark-circle-outline" title={l.title}
          subtitle={`${fmtDate(l.date)} · ${l.entries.reduce((s, e) => s + e.sets.length, 0)} series${l.durationSec ? ` · ${Math.round(l.durationSec / 60)} min` : ''}${l.rpe ? ` · esfuerzo ${l.rpe}/10` : ''}`} />
      )) : <Empty title="Aún no hay registros" text="Completa tu primera rutina para verla aquí." />}
    </Screen>
  );
}
