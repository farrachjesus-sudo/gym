import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as T from '../domain/timerEngine';
import type { Preferences } from '../domain/models';
import { AudioEngine } from '../services/audio/AudioEngine';
import { monotonicNow } from '../services/clock';

const PERSIST_KEY = 'farrach.timer.v2';
const KEEP_AWAKE_TAG = 'farrach-timer';

interface Options {
  prefs: Preferences;
  sounds: boolean;
  music: boolean;
  onFinish?: (elapsedMs: number) => void;
}

/**
 * Cronómetro fiable: el estado es un ancla del reloj monótono (ver timerEngine.ts y services/clock.ts). El intervalo solo
 * refresca la pantalla; si Android lo congela, al volver se recalcula la fase exacta.
 * El estado se guarda en disco para recuperar el entrenamiento si el sistema cierra la app.
 */
export function useIntervalTimer(rawConfig: T.TimerConfig, opts: Options) {
  const rawKey = JSON.stringify(rawConfig);
  const config = useMemo(() => T.sanitizeConfig(JSON.parse(rawKey) as T.TimerConfig), [rawKey]);
  const configKey = useMemo(() => JSON.stringify(config), [config]);
  const phases = useMemo(() => T.buildPhases(config), [config]);
  const [run, setRun] = useState<T.RunState>(T.IDLE);
  const [now, setNow] = useState(() => monotonicNow());
  const snap = T.snapshot(phases, run, now, config.cycles);
  // El final se DERIVA del tiempo; no hace falta escribirlo en el estado.
  const status: T.RunStatus = snap.status === 'finished' && run.status !== 'idle' ? 'finished' : run.status;

  const optsRef = useRef(opts);
  useEffect(() => { optsRef.current = opts; });
  const lastPhase = useRef<number>(-1);
  const lastBeepSecond = useRef<number>(-1);
  const finishedFired = useRef(false);

  // Recuperación tras cierre por el sistema.
  useEffect(() => {
    AsyncStorage.getItem(PERSIST_KEY).then((raw) => {
      if (!raw) return;
      try {
        const saved = JSON.parse(raw) as { configKey: string; saved: T.SavedRun };
        // Al recuperar, queda en pausa para que el usuario decida continuar.
        if (saved.configKey === configKey) setRun((r) => (r.status === 'idle' ? T.restoreRun(saved.saved, Date.now()) : r));
      } catch { /* ignore */ }
    });
  }, [configKey]);

  useEffect(() => {
    if (status === 'idle' || status === 'finished') AsyncStorage.removeItem(PERSIST_KEY);
    else AsyncStorage.setItem(PERSIST_KEY, JSON.stringify({ configKey, saved: T.saveRun(run, monotonicNow(), Date.now()) }));
  }, [run, status, configKey]);

  // Refresco de pantalla.
  useEffect(() => {
    if (status !== 'running') return;
    const id = setInterval(() => setNow(monotonicNow()), 200);
    return () => clearInterval(id);
  }, [status]);

  // Vuelta a primer plano (llamadas, multitarea, pantalla apagada).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        setNow(monotonicNow());
        if (status === 'running') AudioEngine.resumeIfWanted();
      }
    });
    return () => sub.remove();
  }, [status]);

  // Pantalla siempre encendida durante el entrenamiento.
  useEffect(() => {
    if (status === 'running' && opts.prefs.keepAwake) {
      activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
      return () => { deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {}); };
    }
  }, [status, opts.prefs.keepAwake]);

  const musicOn = () => optsRef.current.music && optsRef.current.prefs.musicEnabled;
  const fxOn = () => optsRef.current.sounds && optsRef.current.prefs.fxEnabled;
  const haptic = (kind: 'light' | 'heavy' | 'success') => {
    if (!optsRef.current.prefs.haptics) return;
    if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else Haptics.impactAsync(kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const phaseIndex = snap.phaseIndex;
  const phaseKind = snap.phase?.kind;
  const remainingSec = Math.ceil(snap.remainingMs / 1000);
  const totalMs = snap.totalMs;
  const finishedElapsedMs = run.status === 'finished' ? run.accumulatedMs : totalMs;

  // Avisos y música según la fase.
  useEffect(() => {
    if (status === 'idle') { lastPhase.current = -1; finishedFired.current = false; return; }
    if (status === 'finished') {
      if (!finishedFired.current) {
        finishedFired.current = true;
        if (fxOn()) AudioEngine.playFx('finish');
        haptic('success');
        if (musicOn()) AudioEngine.playMusic('finalizacion');
        optsRef.current.onFinish?.(finishedElapsedMs);
      }
      return;
    }
    if (status !== 'running') return;
    if (phaseIndex !== lastPhase.current) {
      const kind = phaseKind;
      const first = lastPhase.current === -1;
      lastPhase.current = phaseIndex;
      lastBeepSecond.current = -1;
      if (kind === 'work') { if (fxOn()) AudioEngine.playFx('roundStart'); haptic('heavy'); }
      if (kind === 'rest' && !first) { if (fxOn()) AudioEngine.playFx('rest'); haptic('light'); }
      if (musicOn() && optsRef.current.prefs.autoMusicOnStart) {
        const amb = kind === 'prep' ? 'preparacion' : optsRef.current.prefs.ambience === 'preparacion' ? 'entrenamiento' : optsRef.current.prefs.ambience;
        if (AudioEngine.currentAmbience !== amb || !AudioEngine.isMusicPlaying) AudioEngine.playMusic(amb);
      }
    }
    // Cuenta regresiva en los últimos 3 segundos de cada fase.
    if (remainingSec <= 3 && remainingSec >= 1 && remainingSec !== lastBeepSecond.current) {
      lastBeepSecond.current = remainingSec;
      if (fxOn()) AudioEngine.playFx('countdown');
    }
  }, [phaseIndex, phaseKind, remainingSec, status, finishedElapsedMs]);

  const startT = useCallback(() => { finishedFired.current = false; lastPhase.current = -1; const t = monotonicNow(); setNow(t); setRun(T.start(t)); }, []);
  const pauseT = useCallback(() => { const t = monotonicNow(); setNow(t); setRun((r) => T.pause(r, t)); AudioEngine.pauseMusic(); }, []);
  const resumeT = useCallback(() => {
    const t = monotonicNow(); setNow(t); setRun((r) => T.resume(r, t));
    if (musicOn() && optsRef.current.prefs.autoMusicOnStart && AudioEngine.currentAmbience) AudioEngine.playMusic(AudioEngine.currentAmbience);
  }, []);
  const resetT = useCallback(() => { setRun(T.reset()); setNow(monotonicNow()); AudioEngine.pauseMusic(); }, []);
  const finishT = useCallback(() => { const t = monotonicNow(); setNow(t); setRun((r) => T.finish(r, t, T.totalDurationMs(phases))); }, [phases]);

  // Al salir de la pantalla se detiene la música.
  useEffect(() => () => AudioEngine.pauseMusic(), []);

  return { snap, run: { ...run, status }, config, phases, start: startT, pause: pauseT, resume: resumeT, reset: resetT, finish: finishT };
}
