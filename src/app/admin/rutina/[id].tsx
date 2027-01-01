import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Chip, Field, Header, Screen, SectionTitle, Segmented } from '../../../components/ui';
import { attempt, confirm } from '../../../components/feedback';
import { useMe } from '../../../context/AuthContext';
import * as api from '../../../data/api';
import { guidedRoutine } from '../../../data/guided';
import { useDb } from '../../../data/store';
import { AREA_LABEL, type Area, type Routine, type RoutineItem } from '../../../domain/models';
import { colors, spacing, type } from '../../../theme';

const AREAS = Object.keys(AREA_LABEL) as Area[];

export default function RutinaEditor() {
  const { id, cliente, base } = useLocalSearchParams<{ id: string; cliente?: string; base?: string }>();
  const me = useMe();
  const db = useDb();
  const existing = db.routines.find((r) => r.id === id);
  const ready = base ? guidedRoutine(base, db.exercises) : undefined; // copia de una rutina lista
  const [r, setR] = useState<Routine>(existing ?? (ready ? {
    ...ready, id: api.newId(), timerPresetId: db.timerPresets.some((t) => t.id === ready.timerPresetId) ? ready.timerPresetId : undefined,
  } : undefined) ?? {
    id: api.newId(), name: '', area: 'boxeo', description: '', clientIds: cliente ? [cliente] : [], items: [], updatedAt: '',
  });
  const [pickArea, setPickArea] = useState<Area>(r.area);
  const clients = db.users.filter((u) => u.role === 'client' && u.status === 'active');

  const setItem = (i: number, patch: Partial<RoutineItem>) => setR({ ...r, items: r.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i: number, d: -1 | 1) => {
    const items = [...r.items]; const j = i + d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]]; setR({ ...r, items });
  };
  const num = (v: string) => Math.max(0, Number(v.replace(/[^\d.]/g, '')) || 0);

  const save = async () => { if (await attempt(() => api.upsertRoutine(me, r), 'Rutina guardada')) router.back(); };

  return (
    <Screen>
      <Header overline={existing ? 'EDITAR RUTINA' : 'NUEVA RUTINA'} title={r.name || 'Rutina'} />
      {ready ? <Text style={[type.small, { marginBottom: spacing.md }]}>Estás viendo una rutina lista. Si la guardas se crea una copia tuya: cámbiala y asígnala a quien quieras. La original no cambia.</Text> : null}
      <Field label="Nombre" value={r.name} onChangeText={(v) => setR({ ...r, name: v })} />
      <Segmented<Area> label="Área" value={r.area} onChange={(v) => { setR({ ...r, area: v }); setPickArea(v); }}
        options={AREAS.map((a) => ({ value: a, label: a === 'preparacion' ? 'Prep. física' : a[0].toUpperCase() + a.slice(1) }))} />
      <Field label="Descripción / objetivo" value={r.description} onChangeText={(v) => setR({ ...r, description: v })} multiline />

      <Text style={[type.overline, { marginBottom: 6 }]}>CRONÓMETRO ASOCIADO</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Chip label="Ninguno" active={!r.timerPresetId} onPress={() => setR({ ...r, timerPresetId: undefined })} />
        {db.timerPresets.map((t) => <Chip key={t.id} label={t.name} active={r.timerPresetId === t.id} onPress={() => setR({ ...r, timerPresetId: t.id })} />)}
      </ScrollView>

      <SectionTitle overline="EJERCICIOS" title={`${r.items.length} asignados`} />
      {r.items.map((it, i) => {
        const ex = db.exercises.find((e) => e.id === it.exerciseId);
        return (
          <Card key={`${it.exerciseId}-${i}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
              <Text style={[type.subtitle, { flex: 1 }]}>{i + 1}. {ex?.name}</Text>
              <Pressable onPress={() => move(i, -1)} hitSlop={6}><Ionicons name="arrow-up" size={20} color={colors.textMuted} /></Pressable>
              <Pressable onPress={() => move(i, 1)} hitSlop={6} style={{ marginHorizontal: 10 }}><Ionicons name="arrow-down" size={20} color={colors.textMuted} /></Pressable>
              <Pressable onPress={() => setR({ ...r, items: r.items.filter((_, j) => j !== i) })} hitSlop={6}><Ionicons name="trash-outline" size={20} color={colors.danger} /></Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}><Field label="Series" keyboardType="number-pad" value={String(it.sets)} onChangeText={(v) => setItem(i, { sets: Math.max(1, num(v)) })} /></View>
              <View style={{ flex: 1 }}><Field label="Reps / tiempo" value={it.reps} onChangeText={(v) => setItem(i, { reps: v })} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}><Field label="Carga (kg)" keyboardType="decimal-pad" value={it.loadKg ? String(it.loadKg) : ''} onChangeText={(v) => setItem(i, { loadKg: num(v) || undefined })} /></View>
              <View style={{ flex: 1 }}><Field label="Descanso (s)" keyboardType="number-pad" value={String(it.restSec)} onChangeText={(v) => setItem(i, { restSec: num(v) })} /></View>
            </View>
            <Field label="Indicaciones" value={it.notes ?? ''} onChangeText={(v) => setItem(i, { notes: v })} />
          </Card>
        );
      })}

      <Text style={[type.overline, { marginTop: spacing.md, marginBottom: 6 }]}>AÑADIR EJERCICIO</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {AREAS.map((a) => <Chip key={a} label={AREA_LABEL[a]} active={pickArea === a} onPress={() => setPickArea(a)} />)}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {db.exercises.filter((e) => e.area === pickArea).map((e) => (
          <Chip key={e.id} label={`+ ${e.name}`} onPress={() => setR({ ...r, items: [...r.items, { exerciseId: e.id, sets: 3, reps: '10', restSec: 60 }] })} />
        ))}
      </View>

      <SectionTitle overline="ASIGNACIÓN" title="Clientes" />
      {clients.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {clients.map((c) => {
            const on = r.clientIds.includes(c.id);
            return <Chip key={c.id} label={c.name} active={on} onPress={() => setR({ ...r, clientIds: on ? r.clientIds.filter((x) => x !== c.id) : [...r.clientIds, c.id] })} />;
          })}
        </View>
      ) : <Text style={type.small}>Aún no hay clientes activos. Se puede guardar como plantilla.</Text>}

      <Button label="Guardar rutina" icon="save-outline" onPress={save} style={{ marginTop: spacing.xl }} />
      {existing ? (
        <Button variant="danger" label="Eliminar" style={{ marginTop: spacing.sm }}
          onPress={async () => { if (await confirm('Eliminar rutina', '¿Eliminar definitivamente?', 'Eliminar', true) && await attempt(() => api.deleteRoutine(me, r.id))) router.back(); }} />
      ) : null}
    </Screen>
  );
}
