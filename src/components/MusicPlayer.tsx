import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import type { Ambience } from '../domain/models';
import { AudioEngine } from '../services/audio/AudioEngine';
import { colors, radius, spacing, type } from '../theme';
import { Card, ToggleRow, VolumeControl } from './ui';

const ORDER: Ambience[] = ['preparacion', 'entrenamiento', 'finalizacion'];
const ICON = { preparacion: 'hourglass-outline', entrenamiento: 'flash-outline', finalizacion: 'trophy-outline' } as const;

/** Vuelve a dibujar el componente cuando cambia el estado del motor de audio. */
export function useAudioEngine() {
  const [, setTick] = useState(0);
  useEffect(() => AudioEngine.subscribe(() => setTick((n) => n + 1)), []);
}

/** Reproductor: activar/desactivar, volumen, ambiente, avisos independientes y preferencias. */
export function MusicPlayer({ compact = false }: { compact?: boolean }) {
  const { prefs, updatePrefs } = useAuth();
  const [playing, setPlaying] = useState(AudioEngine.isMusicPlaying);
  const [current, setCurrent] = useState<Ambience>(AudioEngine.currentAmbience ?? prefs.ambience);
  const [, setTick] = useState(0);
  const allowed = AudioEngine.musicAllowed;
  const info = AudioEngine.trackInfo(current);

  useEffect(() => { AudioEngine.setMusicVolume(prefs.musicVolume); }, [prefs.musicVolume]);
  // Refleja lo que hace el cronómetro (inicio automático, cambio de ambiente, pausa).
  useEffect(() => AudioEngine.subscribe(() => {
    setPlaying(AudioEngine.isMusicPlaying);
    if (AudioEngine.currentAmbience) setCurrent(AudioEngine.currentAmbience);
    setTick((n) => n + 1);
  }), []);

  const toggle = async () => {
    if (playing) { AudioEngine.pauseMusic(); setPlaying(false); }
    else if (prefs.musicEnabled && allowed) { await AudioEngine.playMusic(current); setPlaying(AudioEngine.isMusicPlaying); }
  };
  const select = async (a: Ambience) => {
    setCurrent(a);
    await AudioEngine.switchAmbience(a);
    updatePrefs({ ambience: a });
  };

  return (
    <Card highlight>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pausar música' : 'Reproducir música'} onPress={toggle}
          disabled={!prefs.musicEnabled || !allowed}
          style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: prefs.musicEnabled && allowed ? colors.gold : colors.border, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={playing ? 'pause' : 'play'} size={24} color={colors.black} style={{ marginLeft: playing ? 0 : 3 }} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={type.overline}>MÚSICA DE ENTRENAMIENTO</Text>
          <Text style={type.subtitle}>{info.title}</Text>
          <Text style={type.small} numberOfLines={1}>{allowed ? info.subtitle : 'Tu entrenador desactivó la música'}</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: spacing.lg }}>
        {ORDER.map((a) => {
          const active = a === current;
          return (
            <Pressable key={a} onPress={() => select(a)} accessibilityRole="button" accessibilityState={{ selected: active }}
              style={{ flex: 1, padding: 10, borderRadius: radius.md, borderWidth: 1, borderColor: active ? colors.gold : colors.border, backgroundColor: active ? colors.goldSoft : 'transparent', alignItems: 'center' }}>
              <Ionicons name={ICON[a]} size={18} color={active ? colors.gold : colors.textMuted} />
              <Text style={{ color: active ? colors.gold : colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 4 }}>
                {a === 'preparacion' ? 'PREPARACIÓN' : a === 'entrenamiento' ? 'ENTRENAMIENTO' : 'FINALIZACIÓN'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <VolumeControl label="Volumen música" value={prefs.musicVolume} onChange={(v) => updatePrefs({ musicVolume: v })} icon="musical-notes" />
      {!compact ? (
        <>
          <VolumeControl label="Volumen avisos del cronómetro" value={prefs.fxVolume} onChange={(v) => { updatePrefs({ fxVolume: v }); AudioEngine.setFxVolume(v); AudioEngine.playFx('countdown'); }} icon="notifications" />
          <ToggleRow label="Música activada" value={prefs.musicEnabled} onChange={(v) => { updatePrefs({ musicEnabled: v }); if (!v) { AudioEngine.pauseMusic(); setPlaying(false); } }} />
          <ToggleRow label="Iniciar música con el cronómetro" hint="Preparación → entrenamiento → finalización automáticamente" value={prefs.autoMusicOnStart} onChange={(v) => updatePrefs({ autoMusicOnStart: v })} />
          <ToggleRow label="Avisos sonoros del cronómetro" hint="Suenan por encima de la música (la música baja al sonar)" value={prefs.fxEnabled} onChange={(v) => updatePrefs({ fxEnabled: v })} />
          <ToggleRow label="Vibración" value={prefs.haptics} onChange={(v) => updatePrefs({ haptics: v })} />
          <ToggleRow label="Mantener pantalla encendida" value={prefs.keepAwake} onChange={(v) => updatePrefs({ keepAwake: v })} />
        </>
      ) : null}
    </Card>
  );
}
