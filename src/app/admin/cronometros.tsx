import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Field, Header, ListRow, Screen, ToggleRow } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import type { TimerPreset } from '../../domain/models';
import { buildPhases, formatClock, totalDurationMs } from '../../domain/timerEngine';
import { findExercise } from '../../domain/technique';
import { officialVideo } from '../../domain/videos';
import { spacing, type } from '../../theme';

/** Configuración de cronómetros: trabajo, descanso, ciclos, ejercicios, sonidos y música. */
export default function Cronometros() {
  const me = useMe();
  const db = useDb();
  const [edit, setEdit] = useState<TimerPreset | null>(null);
  const n = (v: string) => Number(v.replace(/\D/g, '')) || 0;

  if (edit) {
    return (
      <Screen>
        <Header overline="CRONÓMETRO" title={edit.name || 'Nuevo programa'} back={false} />
        <Field label="Nombre" value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}><Field label="Trabajo (s)" keyboardType="number-pad" value={String(edit.workSec)} onChangeText={(v) => setEdit({ ...edit, workSec: n(v) })} /></View>
          <View style={{ flex: 1 }}><Field label="Descanso (s)" keyboardType="number-pad" value={String(edit.restSec)} onChangeText={(v) => setEdit({ ...edit, restSec: n(v) })} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}><Field label="Ciclos" keyboardType="number-pad" value={String(edit.cycles)} onChangeText={(v) => setEdit({ ...edit, cycles: n(v) })} /></View>
          <View style={{ flex: 1 }}><Field label="Preparación (s)" keyboardType="number-pad" value={String(edit.prepSec)} onChangeText={(v) => setEdit({ ...edit, prepSec: n(v) })} /></View>
        </View>
        <Field label="Ejercicios (uno por línea)" multiline value={edit.exercises.join('\n')}
          onChangeText={(v) => setEdit({ ...edit, exercises: v.split('\n').map((x) => x.toUpperCase()) })}
          hint={`Duración total: ${formatClock(totalDurationMs(buildPhases(edit)))}`} />
        <Card>
          <Text style={[type.overline, { marginBottom: 6 }]}>VER TÉCNICA DURANTE EL ENTRENAMIENTO</Text>
          {edit.exercises.map((x) => x.trim()).filter(Boolean).map((x, i) => {
            const found = findExercise(x, db.exercises);
            return <Text key={i} style={type.small}>{found ? `✓ ${x} → ${found.name}${officialVideo(db.exerciseVideos, found.id) ? ' · con video' : ' · sin video'}` : `✗ ${x} → no está en la biblioteca. Escribe el nombre exacto del ejercicio.`}</Text>;
          })}
        </Card>
        <Card>
          <ToggleRow label="Sonidos" value={edit.sounds} onChange={(v) => setEdit({ ...edit, sounds: v })} />
          <ToggleRow label="Música" value={edit.music} onChange={(v) => setEdit({ ...edit, music: v })} />
        </Card>
        <Button label="Guardar" onPress={async () => {
          const clean = { ...edit, exercises: edit.exercises.map((x) => x.trim()).filter(Boolean) };
          if (await attempt(() => api.upsertTimerPreset(me, clean))) setEdit(null);
        }} />
        <Button variant="ghost" label="Probar" onPress={() => router.push({ pathname: '/cronometro', params: { preset: edit.id } })} />
        <Button variant="ghost" label="Cancelar" onPress={() => setEdit(null)} />
        {db.timerPresets.some((t) => t.id === edit.id) ? (
          <Button variant="danger" label="Eliminar" onPress={async () => { if (await confirm('Eliminar programa', '¿Eliminar este cronómetro?', 'Eliminar', true) && await attempt(() => api.deleteTimerPreset(me, edit.id))) setEdit(null); }} />
        ) : null}
      </Screen>
    );
  }
  return (
    <Screen>
      <Header overline="CONFIGURAR" title="Cronómetros" />
      <Button icon="add" label="Nuevo programa" style={{ marginBottom: spacing.md }}
        onPress={() => setEdit({ id: api.newId(), name: '', prepSec: 10, workSec: 60, restSec: 30, cycles: 3, exercises: ['JAB-CROSS'], sounds: true, music: true })} />
      {db.timerPresets.map((t) => (
        <ListRow key={t.id} icon="timer-outline" title={t.name}
          subtitle={`${t.workSec}s trabajo · ${t.restSec}s descanso · ${t.cycles} ciclos · ${t.exercises.join(', ')}`} onPress={() => setEdit(t)} />
      ))}
    </Screen>
  );
}
