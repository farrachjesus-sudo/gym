import React, { useMemo, useReducer, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Empty, Field, Header, Screen, Segmented } from '../../components/ui';
import { attempt } from '../../components/feedback';
import { TechniqueDock } from '../../components/live/TechniqueDock';
import { withRole } from '../../components/guards';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { guidedRoutine, isGuided } from '../../data/guided';
import { useDb } from '../../data/store';
import type { SetLog } from '../../domain/models';
import { AREA_LABEL } from '../../domain/models';
import { DOCK_CLOSED, dockReducer } from '../../domain/technique';
import { officialVideo } from '../../domain/videos';
import { monotonicNow } from '../../services/clock';
import { colors, radius, spacing, type } from '../../theme';

/** Ejecución de rutina: instrucciones, registro de cargas/repeticiones y finalización. */
function RutinaRun() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const db = useDb();
  const routine = api.scoped.routines(db, me).find((r) => r.id === id) ?? guidedRoutine(id, db.exercises);
  const guided = !!routine && isGuided(routine.id);
  const equipment = guided ? [...new Set(routine.items.flatMap((it) => (db.exercises.find((e) => e.id === it.exerciseId)?.equipment ?? '').toLowerCase().split(/,\s*/)).filter((e) => e && !e.startsWith('ninguno')))] : [];
  const [startedAt] = useState(() => monotonicNow());
  const [sets, setSets] = useState<Record<string, SetLog[]>>(() =>
    Object.fromEntries((routine?.items ?? []).map((it) => [it.exerciseId, Array.from({ length: it.sets }, () => ({ reps: 0, loadKg: it.loadKg ?? 0 }))])));
  const [done, setDone] = useState<Record<string, boolean[]>>({});
  const [rpe, setRpe] = useState('7');
  const [notes, setNotes] = useState('');
  // Técnica del ejercicio elegido y del que sigue en la rutina. No toca las series ni el tiempo del entrenamiento.
  const [dock, dockDispatch] = useReducer(dockReducer, DOCK_CLOSED);
  const [techAt, setTechAt] = useState(0);
  const dockItem = (i: number) => {
    const it = routine?.items[i];
    const exercise = it && db.exercises.find((e) => e.id === it.exerciseId);
    return it ? { label: exercise?.name ?? 'Ejercicio', exercise, video: officialVideo(db.exerciseVideos, exercise?.id) } : undefined;
  };
  const total = useMemo(() => (routine?.items ?? []).reduce((s, i) => s + i.sets, 0), [routine]);
  const completed = Object.values(done).flat().filter(Boolean).length;

  if (!routine) return <Screen><Header title="Rutina" /><Empty title="Rutina no disponible" /></Screen>;

  const upd = (exId: string, i: number, k: keyof SetLog, v: string) =>
    setSets((s) => ({ ...s, [exId]: s[exId].map((x, j) => (j === i ? { ...x, [k]: Math.max(0, Number(v.replace(',', '.')) || 0) } : x)) }));
  const toggle = (exId: string, i: number) => setDone((d) => { const arr = [...(d[exId] ?? [])]; arr[i] = !arr[i]; return { ...d, [exId]: arr }; });

  const finish = async () => {
    const entries = routine.items.map((it) => ({ exerciseId: it.exerciseId, sets: sets[it.exerciseId].filter((_, i) => done[it.exerciseId]?.[i]) })).filter((e) => e.sets.length);
    const ok = await attempt(() => api.saveWorkoutLog(me, {
      routineId: guided ? undefined : routine.id, title: routine.name, date: new Date().toISOString(), entries, completed: true,
      durationSec: Math.round((monotonicNow() - startedAt) / 1000), rpe: Number(rpe), notes,
    }), '¡Entrenamiento completado!');
    if (ok) router.replace('/progreso');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
    <Screen>
      <Header overline={AREA_LABEL[routine.area].toUpperCase()} title={routine.name}
        right={<Pressable accessibilityLabel="Cronómetro" onPress={() => router.push({ pathname: '/cronometro', params: routine.timerPresetId ? { preset: routine.timerPresetId } : {} })}><Ionicons name="timer-outline" size={26} color={colors.gold} /></Pressable>} />
      <View style={{ height: 6, backgroundColor: colors.graphite, borderRadius: 3, marginBottom: spacing.lg, overflow: 'hidden' }}>
        <View style={{ height: 6, width: `${total ? (completed / total) * 100 : 0}%`, backgroundColor: colors.gold }} />
      </View>
      {routine.description ? <Text style={[type.small, { marginBottom: spacing.md }]}>{routine.description}</Text> : null}
      {guided ? (
        <Card>
          <Text style={type.overline}>ANTES DE EMPEZAR</Text>
          {equipment.length ? <Text style={[type.body, { marginTop: 6 }]}>Necesitas: {equipment.join(', ')}.</Text> : null}
          <Text style={[type.body, { marginTop: 6 }]}>Usa un peso con el que podrías hacer 2 o 3 repeticiones más. Si sientes dolor o mareo, para.</Text>
          {me.profile?.relevantInfo ? <Text style={[type.body, { marginTop: 6, color: colors.gold }]}>Anotaste una lesión o enfermedad: pregúntale a tu entrenador antes de hacer esta rutina.</Text> : null}
        </Card>
      ) : null}

      {routine.items.map((it, idx) => {
        const ex = db.exercises.find((e) => e.id === it.exerciseId);
        return (
          <Card key={`${it.exerciseId}-${idx}`}>
            <Pressable onPress={() => router.push(`/ejercicio/${it.exerciseId}`)} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={type.subtitle}>{idx + 1}. {ex?.name ?? 'Ejercicio'}</Text>
                <Text style={type.small}>{it.sets} × {it.reps}{it.loadKg ? ` · ${it.loadKg} kg` : ''} · descanso {it.restSec}s</Text>
                {it.notes ? <Text style={[type.small, { color: colors.gold }]}>{it.notes}</Text> : null}
              </View>
              <Ionicons name="information-circle-outline" size={22} color={colors.gold} />
            </Pressable>
            {ex ? <Button small variant="outline" icon="videocam-outline" label="Ver técnica" style={{ marginTop: spacing.sm }} onPress={() => { setTechAt(idx); dockDispatch({ type: 'open', tab: 'current' }); }} /> : null}
            <View style={{ flexDirection: 'row', marginTop: spacing.md, marginBottom: 4 }}>
              <Text style={[type.small, { width: 52 }]}>SERIE</Text>
              <Text style={[type.small, { flex: 1 }]}>REPS</Text>
              <Text style={[type.small, { flex: 1 }]}>KG</Text>
              <View style={{ width: 36 }} />
            </View>
            {sets[it.exerciseId]?.map((s, i) => {
              const isDone = !!done[it.exerciseId]?.[i];
              return (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <Text style={{ width: 44, color: colors.gold, fontWeight: '800' }}>{i + 1}</Text>
                  <TextInput keyboardType="number-pad" value={s.reps ? String(s.reps) : ''} placeholder={it.reps} placeholderTextColor={colors.textDim}
                    onChangeText={(v) => upd(it.exerciseId, i, 'reps', v)} style={inputStyle} accessibilityLabel={`Repeticiones serie ${i + 1}`} />
                  <TextInput keyboardType="decimal-pad" value={s.loadKg ? String(s.loadKg) : ''} placeholder="0" placeholderTextColor={colors.textDim}
                    onChangeText={(v) => upd(it.exerciseId, i, 'loadKg', v)} style={inputStyle} accessibilityLabel={`Carga serie ${i + 1}`} />
                  <Pressable onPress={() => toggle(it.exerciseId, i)} accessibilityRole="checkbox" accessibilityState={{ checked: isDone }} hitSlop={8}>
                    <Ionicons name={isDone ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={isDone ? colors.gold : colors.textDim} />
                  </Pressable>
                </View>
              );
            })}
          </Card>
        );
      })}

      <Segmented label="¿Qué tan duro se sintió? (10 = lo máximo)" value={rpe} onChange={setRpe} options={['5', '6', '7', '8', '9', '10'].map((v) => ({ value: v, label: v }))} />
      <Field label="Notas para tu entrenador" value={notes} onChangeText={setNotes} multiline />
      <Button label="Finalizar entrenamiento" icon="trophy-outline" onPress={finish} disabled={completed === 0} />
    </Screen>
    <TechniqueDock state={dock} dispatch={dockDispatch} current={dockItem(techAt) ?? { label: 'Ejercicio' }} next={dockItem(techAt + 1)} />
    </View>
  );
}

const inputStyle = { flex: 1, minWidth: 0, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, color: colors.white, paddingHorizontal: 10, paddingVertical: 8 } as const;
export default withRole('client', RutinaRun);
