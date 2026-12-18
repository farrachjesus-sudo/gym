import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { Button, Card, Chip, Field, Header, ListRow, Screen, Segmented } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { EXERCISES } from '../../data/seed';
import { AREA_LABEL, type Area, type Exercise } from '../../domain/models';
import { spacing } from '../../theme';

const AREAS = Object.keys(AREA_LABEL) as Area[];
const blank = (area: Area): Exercise => ({ id: api.newId(), name: '', area, category: '', level: 'inicial', equipment: '', muscles: '', instructions: [], safety: [] });

/** Biblioteca de ejercicios (instrucciones, seguridad y enlace a demostración). */
export default function Ejercicios() {
  const me = useMe();
  const db = useDb();
  const [area, setArea] = useState<Area>('boxeo');
  const [edit, setEdit] = useState<Exercise | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const missing = EXERCISES.filter((e) => !db.exercises.some((x) => x.id === e.id)).length;
  const isNew = edit && !db.exercises.some((e) => e.id === edit.id);

  if (edit) {
    const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
    return (
      <Screen>
        <Header overline="EJERCICIO" title={edit.name || 'Nuevo ejercicio'} back={false} />
        <Field label="Nombre" value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} />
        <Segmented<Area> label="Área" value={edit.area} onChange={(v) => setEdit({ ...edit, area: v })} options={AREAS.map((a) => ({ value: a, label: a === 'preparacion' ? 'Prep.' : a[0].toUpperCase() + a.slice(1) }))} />
        <Field label="Categoría" value={edit.category} onChangeText={(v) => setEdit({ ...edit, category: v })} placeholder="Ej.: Golpes rectos, Tren superior…" />
        <Segmented<Exercise['level']> label="Nivel" value={edit.level} onChange={(v) => setEdit({ ...edit, level: v })} options={[{ value: 'inicial', label: 'Inicial' }, { value: 'intermedio', label: 'Intermedio' }, { value: 'avanzado', label: 'Avanzado' }]} />
        <Field label="Equipamiento" value={edit.equipment} onChangeText={(v) => setEdit({ ...edit, equipment: v })} />
        <Field label="Músculos" value={edit.muscles} onChangeText={(v) => setEdit({ ...edit, muscles: v })} />
        <Field label="Instrucciones (una por línea)" multiline value={edit.instructions.join('\n')} onChangeText={(v) => setEdit({ ...edit, instructions: lines(v) })} />
        <Field label="Seguridad (una por línea)" multiline value={edit.safety.join('\n')} onChangeText={(v) => setEdit({ ...edit, safety: lines(v) })} />
        <Field label="Video de demostración (YouTube o enlace .mp4)" value={edit.demoUrl ?? ''} autoCapitalize="none" onChangeText={(v) => setEdit({ ...edit, demoUrl: v.trim() || undefined })}
          hint="Graba tus videos (guía en docs/VIDEOS.md), súbelos a YouTube como “No listado” y pega aquí el enlace. Un enlace .mp4 se reproduce dentro de la app." />
        <Button label="Guardar" onPress={async () => {
          if (edit.demoUrl && !/^https:\/\//.test(edit.demoUrl)) return attempt(async () => { throw new api.AppError('El enlace debe empezar por https://'); });
          if (await attempt(() => api.upsertExercise(me, edit))) setEdit(null);
        }} />
        <Button variant="ghost" label="Cancelar" onPress={() => setEdit(null)} />
        {!isNew ? <Button variant="danger" label="Eliminar" onPress={async () => { if (await confirm('Eliminar ejercicio', '¿Eliminar de la biblioteca?', 'Eliminar', true) && await attempt(() => api.deleteExercise(me, edit.id))) setEdit(null); }} /> : null}
      </Screen>
    );
  }

  return (
    <Screen>
      <Header overline="ACTUALIZAR CONTENIDOS" title="Ejercicios" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        {AREAS.map((a) => <Chip key={a} label={`${AREA_LABEL[a]} (${db.exercises.filter((e) => e.area === a).length})`} active={a === area} onPress={() => { setArea(a); setCat(null); }} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        <Chip label="Todas" active={!cat} onPress={() => setCat(null)} />
        {[...new Set(db.exercises.filter((e) => e.area === area).map((e) => e.category))].map((c) => <Chip key={c} label={c} active={c === cat} onPress={() => setCat(c)} />)}
      </ScrollView>
      {missing ? <Button icon="download-outline" label={`Añadir ${missing} ejercicios nuevos del catálogo`} style={{ marginBottom: spacing.sm }}
        onPress={() => attempt(() => api.addCatalogExercises(me), `${missing} ejercicios añadidos`)} /> : null}
      <Button variant="outline" icon="add" label="Nuevo ejercicio" onPress={() => setEdit(blank(area))} style={{ marginBottom: spacing.md }} />
      <Card style={{ padding: 0, paddingHorizontal: spacing.sm }}>
        {db.exercises.filter((e) => e.area === area && (!cat || e.category === cat)).map((e) => (
          <ListRow key={e.id} title={e.name} subtitle={`${e.category} · ${e.level}${e.demoUrl ? ' · con demostración' : ''}`} onPress={() => setEdit(e)} />
        ))}
      </Card>
    </Screen>
  );
}
