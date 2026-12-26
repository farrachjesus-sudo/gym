import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Button, Card, Empty, Field, SectionTitle, Screen, Stat } from '../../components/ui';
import { attempt } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { StreakCard } from '../../components/StreakCard';
import { MyRankCard } from '../../components/MyRankCard';
import { Podium } from '../../components/Podium';
import { colors, spacing, type } from '../../theme';
import { fmtDate } from '../../utils/dates';

function Sparkline({ values, width = 300, height = 70 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - 10) + 5, height - 5 - ((v - min) / span) * (height - 10)]);
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={colors.gold} strokeWidth={2} />
      {pts.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={3} fill={i === pts.length - 1 ? colors.gold : colors.black} stroke={colors.gold} strokeWidth={1.5} />)}
    </Svg>
  );
}

const num = (s: string) => { const n = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(n) && n > 0 ? n : undefined; };

export default function Progreso() {
  const me = useMe();
  const db = useDb();
  const logs = api.scoped.logs(db, me).filter((l) => l.completed);
  const ms = api.scoped.measurements(db, me).sort((a, b) => a.date.localeCompare(b.date));
  const [f, setF] = useState({ weightKg: '', bodyFatPct: '', waistCm: '', chestCm: '', armCm: '', thighCm: '', notes: '' });
  const [open, setOpen] = useState(false);
  const volume = logs.reduce((s, l) => s + l.entries.reduce((a, e) => a + e.sets.reduce((x, st) => x + st.reps * st.loadKg, 0), 0), 0);
  const minutes = Math.round(logs.reduce((s, l) => s + (l.durationSec ?? 0), 0) / 60);
  const weights = ms.map((m) => m.weightKg).filter((x): x is number => x != null);
  const last = ms[ms.length - 1];

  // Mejores marcas por ejercicio (carga máxima registrada)
  const prs = new Map<string, number>();
  logs.forEach((l) => l.entries.forEach((e) => e.sets.forEach((s) => { if (s.loadKg > (prs.get(e.exerciseId) ?? 0)) prs.set(e.exerciseId, s.loadKg); })));

  const save = async () => {
    const ok = await attempt(() => api.addMeasurement(me, {
      date: new Date().toISOString(), weightKg: num(f.weightKg), bodyFatPct: num(f.bodyFatPct), waistCm: num(f.waistCm),
      chestCm: num(f.chestCm), armCm: num(f.armCm), thighCm: num(f.thighCm), notes: f.notes,
    }), 'Medidas registradas');
    if (ok) { setOpen(false); setF({ weightKg: '', bodyFatPct: '', waistCm: '', chestCm: '', armCm: '', thighCm: '', notes: '' }); }
  };

  return (
    <Screen>
      <Text style={type.overline}>MI PROGRESO</Text>
      <Text style={[type.title, { marginBottom: spacing.lg }]}>Rendimiento</Text>
      <Podium />
      <StreakCard clientId={me.id} />
      <MyRankCard />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Stat label="Entrenos" value={logs.length} icon="checkmark-done-outline" />
        <Stat label="Minutos" value={minutes} icon="time-outline" />
        <Stat label="Kilos en total" value={Math.round(volume).toLocaleString('es-CR')} icon="barbell-outline" />
      </View>

      <Text style={[type.small, { marginTop: spacing.sm }]}>«Kilos en total» es la suma de todo el peso que has levantado: carga × repeticiones de cada serie.</Text>

      <SectionTitle overline="COMPOSICIÓN" title="Peso corporal" />
      <Card>
        {weights.length >= 2 ? <Sparkline values={weights} /> : <Text style={type.small}>Registra al menos dos mediciones para ver tu evolución.</Text>}
        {last ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: spacing.md }}>
            {([['Peso', last.weightKg, 'kg'], ['Grasa', last.bodyFatPct, '%'], ['Cintura', last.waistCm, 'cm'], ['Pecho', last.chestCm, 'cm'], ['Brazo', last.armCm, 'cm'], ['Muslo', last.thighCm, 'cm']] as const)
              .filter(([, v]) => v != null).map(([l, v, u]) => (
                <View key={l}><Text style={type.small}>{l}</Text><Text style={[type.subtitle, { color: colors.gold }]}>{v} {u}</Text></View>
              ))}
          </View>
        ) : null}
        {last ? <Text style={[type.small, { marginTop: spacing.sm }]}>Última medición: {fmtDate(last.date)}</Text> : null}
      </Card>

      {open ? (
        <Card highlight>
          <Text style={[type.subtitle, { marginBottom: spacing.md }]}>Nueva medición</Text>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Field label="Peso (kg)" keyboardType="decimal-pad" value={f.weightKg} onChangeText={(v) => setF({ ...f, weightKg: v })} /></View>
            <View style={{ flex: 1 }}><Field label="Grasa (%)" keyboardType="decimal-pad" value={f.bodyFatPct} onChangeText={(v) => setF({ ...f, bodyFatPct: v })} /></View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Field label="Cintura (cm)" keyboardType="decimal-pad" value={f.waistCm} onChangeText={(v) => setF({ ...f, waistCm: v })} /></View>
            <View style={{ flex: 1 }}><Field label="Pecho (cm)" keyboardType="decimal-pad" value={f.chestCm} onChangeText={(v) => setF({ ...f, chestCm: v })} /></View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Field label="Brazo (cm)" keyboardType="decimal-pad" value={f.armCm} onChangeText={(v) => setF({ ...f, armCm: v })} /></View>
            <View style={{ flex: 1 }}><Field label="Muslo (cm)" keyboardType="decimal-pad" value={f.thighCm} onChangeText={(v) => setF({ ...f, thighCm: v })} /></View>
          </View>
          <Field label="Notas" value={f.notes} onChangeText={(v) => setF({ ...f, notes: v })} />
          <Button label="Guardar medición" onPress={save} />
        </Card>
      ) : <Button variant="outline" icon="add" label="Registrar medidas" onPress={() => setOpen(true)} />}

      <SectionTitle overline="FUERZA" title="Mejores marcas" />
      <Text style={[type.small, { marginBottom: spacing.sm }]}>El mayor peso que has registrado en cada ejercicio.</Text>
      {prs.size ? [...prs.entries()].map(([id, kg]) => (
        <View key={id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={type.body}>{db.exercises.find((e) => e.id === id)?.name ?? 'Ejercicio'}</Text>
          <Text style={[type.body, { color: colors.gold, fontWeight: '800' }]}>{kg} kg</Text>
        </View>
      )) : <Empty icon="trophy-outline" title="Sin marcas aún" text="Registra cargas y repeticiones al completar tus rutinas." />}
    </Screen>
  );
}
