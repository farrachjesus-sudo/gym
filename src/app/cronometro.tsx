import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { CircularTimer } from '../components/CircularTimer';
import { Button, Card, Chip, Field, Header, Screen, ToggleRow } from '../components/ui';
import { MusicPlayer } from '../components/MusicPlayer';
import { withRole } from '../components/guards';
import { notify } from '../components/feedback';
import { useAuth, useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { useIntervalTimer } from '../hooks/useIntervalTimer';
import { formatClock, PHASE_LABEL, type TimerConfig } from '../domain/timerEngine';
import { colors, spacing, type } from '../theme';

function Cronometro() {
  const me = useMe();
  const { prefs } = useAuth();
  const db = useDb();
  const params = useLocalSearchParams<{ preset?: string }>();
  const initial = db.timerPresets.find((p) => p.id === params.preset) ?? db.timerPresets.find((p) => p.id === 'tp-mixto') ?? db.timerPresets[0];
  const [presetId, setPresetId] = useState(initial?.id);
  const [cfg, setCfg] = useState<TimerConfig>({
    prepSec: initial?.prepSec ?? 10, workSec: initial?.workSec ?? 60, restSec: initial?.restSec ?? 20,
    cycles: initial?.cycles ?? 3, exercises: initial?.exercises ?? ['JAB-CROSS', 'SENTADILLAS'],
  });
  const [sounds, setSounds] = useState(initial?.sounds ?? true);
  const [music, setMusic] = useState(initial?.music ?? true);
  const [exText, setExText] = useState(cfg.exercises.join(', '));
  const [editing, setEditing] = useState(false);

  const t = useIntervalTimer(cfg, {
    prefs, sounds, music,
    onFinish: (ms) => {
      if (me.role === 'client' && ms > 15000) {
        api.saveWorkoutLog(me, { title: `Cronómetro · ${db.timerPresets.find((p) => p.id === presetId)?.name ?? 'Intervalos'}`, date: new Date().toISOString(), entries: [], completed: true, durationSec: Math.round(ms / 1000), notes: '' }).catch(() => {});
      }
    },
  });
  const { snap, run } = t;
  const idle = run.status === 'idle';
  const label = idle ? 'PREPARADO' : snap.status === 'finished' ? 'COMPLETADO' : run.status === 'paused' ? 'PAUSA' : PHASE_LABEL[snap.phase?.kind ?? 'prep'];
  const shownMs = idle ? (cfg.prepSec > 0 ? cfg.prepSec : cfg.workSec) * 1000 : snap.remainingMs;
  const idleWorkMs = cfg.workSec * 1000;

  const applyPreset = (id: string) => {
    const p = db.timerPresets.find((x) => x.id === id);
    if (!p || !idle) return;
    setPresetId(id);
    setCfg({ prepSec: p.prepSec, workSec: p.workSec, restSec: p.restSec, cycles: p.cycles, exercises: p.exercises });
    setExText(p.exercises.join(', ')); setSounds(p.sounds); setMusic(p.music);
  };
  const numField = (k: 'prepSec' | 'workSec' | 'restSec' | 'cycles', label: string) => (
    <View style={{ flex: 1 }}>
      <Field label={label} keyboardType="number-pad" value={String(cfg[k])} onChangeText={(v) => setCfg({ ...cfg, [k]: Number(v.replace(/\D/g, '')) || 0 })} />
    </View>
  );

  return (
    <Screen>
      <Header overline="CRONÓMETRO DE ENTRENAMIENTO" title="Intervalos" />
      <View style={{ alignItems: 'center', marginVertical: spacing.md }}>
        <CircularTimer
          progress={idle ? 0 : snap.phaseProgress}
          label={label}
          time={formatClock(idle && cfg.prepSec === 0 ? idleWorkMs : shownMs)}
          caption={`CICLO ${idle ? 1 : snap.cycle} DE ${t.config.cycles}`}
          kind={idle ? 'prep' : snap.phase?.kind ?? null}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg }}>
        <Card style={{ flex: 1, marginBottom: 0 }}>
          <Text style={type.overline}>EJERCICIO</Text>
          <Text style={[type.subtitle, { marginTop: 4 }]} numberOfLines={2}>{idle ? t.config.exercises[0] : snap.exercise}</Text>
        </Card>
        <Card style={{ flex: 1, marginBottom: 0 }}>
          <Text style={[type.overline, { color: colors.textMuted }]}>SIGUIENTE</Text>
          <Text style={[type.subtitle, { marginTop: 4, color: '#CFCFCF' }]} numberOfLines={2}>
            {idle ? (t.config.exercises[1] ?? t.config.exercises[0]) : snap.next ?? '—'}
          </Text>
        </Card>
      </View>

      {idle ? (
        <Button label="Iniciar" icon="play" onPress={() => { setEditing(false); t.start(); }} />
      ) : snap.status === 'finished' ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={[type.title, { textAlign: 'center', color: colors.gold }]}>¡ENTRENAMIENTO COMPLETADO!</Text>
          <Text style={[type.small, { textAlign: 'center' }]}>Disciplina. Control. Rendimiento.</Text>
          <Button label="Reiniciar" icon="refresh" onPress={t.reset} />
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {run.status === 'running'
            ? <Button label="Pausar" icon="pause" onPress={t.pause} />
            : <Button label="Continuar" icon="play" onPress={t.resume} />}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button style={{ flex: 1 }} variant="outline" label="Reiniciar" icon="refresh" onPress={t.reset} />
            <Button style={{ flex: 1 }} variant="danger" label="Finalizar" icon="stop" onPress={() => { t.finish(); notify('Entrenamiento finalizado'); }} />
          </View>
        </View>
      )}

      {idle ? (
        <>
          <Text style={[type.overline, { marginTop: spacing.xl, marginBottom: spacing.sm }]}>PROGRAMAS</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {db.timerPresets.map((p) => <Chip key={p.id} label={p.name} active={p.id === presetId} onPress={() => applyPreset(p.id)} />)}
          </ScrollView>
          <Button variant="ghost" icon={editing ? 'chevron-up' : 'options-outline'} label={editing ? 'Ocultar configuración' : 'Configurar'} onPress={() => setEditing(!editing)} />
          {editing ? (
            <Card>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>{numField('workSec', 'Trabajo (s)')}{numField('restSec', 'Descanso (s)')}</View>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>{numField('cycles', 'Ciclos')}{numField('prepSec', 'Preparación (s)')}</View>
              <Field label="Ejercicios (separados por coma)" value={exText}
                onChangeText={(v) => { setExText(v); setCfg({ ...cfg, exercises: v.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) }); }} />
              <ToggleRow label="Sonidos" hint="Campana, descanso y cuenta regresiva 3-2-1" value={sounds} onChange={setSounds} />
              <ToggleRow label="Música" hint="Se activa al iniciar si lo permites en tus preferencias" value={music} onChange={setMusic} />
              <Text style={type.small}>Duración total: {formatClock(t.snap.totalMs)}</Text>
            </Card>
          ) : null}
        </>
      ) : null}

      <View style={{ marginTop: spacing.xl }}><MusicPlayer compact /></View>
    </Screen>
  );
}
export default withRole('any', Cronometro);
