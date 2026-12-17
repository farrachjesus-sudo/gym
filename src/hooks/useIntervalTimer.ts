import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as T from '../domain/timerEngine';
import type { Preferences } from '../domain/models';
import { AudioEngine } from '../services/audio/AudioEngine';

const PERSIST_KEY = 'farrach.timer.v1';
const KEEP_AWAKE_TAG = 'farrach-timer';

interface Options {
  prefs: Preferences;
  sounds: boolean;
  music: boolean;
  onFinish?: (elapsedMs: number) => void;
}

/**
 * Cronómetro fiable: el estado es un ancla de tiempo real (ver timerEngine.ts). El intervalo solo
 * refresca la pantalla; si Android lo congela, al volver se recalcula la fase exacta.
 * El estado se guarda en disco para recuperar el entrenamiento si el sistema cierra la app.
 */
export function useIntervalTimer(rawConfig: T.TimerConfig, opts: Options) {
  const config = useMemo(() => T.sanitizeConfig(rawConfig), [JSON.stringify(rawConfig)]);
  const phases = useMemo(() => T.buildPhases(config), [config]);
  const [run, setRun] = useState<T.RunState>(T.IDLE);
  const [now, setNow] = useState(Date.now());
  const snap = T.snapshot(phases, run, now, config.cycles);

  const optsRef = useRef(opts);
  optsRef.current = opts;
  const lastPhase = useRef<number>(-1);
  const lastBeepSecond = useRef<number>(-1);
  const finishedFired = useRef(false);
  const configKey = JSON.stringify(config);

  // Recuperación tras cierre por el sistema.
  useEffect(() => {
    AsyncStorage.getItem(PERSIST_KEY).then((raw) => {
      if (!raw) return;
      try {
        const saved = JSON.parse(raw) as { configKey: string; run: T.RunState };
        if (saved.configKey === configKey && saved.run.status !== 'idle' && saved.run.status !== 'finished') {
          // Al recuperar, queda en pausa para que el usuario decida continuar.
          setRun(T.pause(saved.run, Date.now()));
        }
      } catch { /* ignore */ }
    });
  }, [configKey]);

  useEffect(() => {
    if (run.status === 'idle' || run.status === 'finished') AsyncStorage.removeItem(PERSIST_KEY);
    else AsyncStorage.setItem(PERSIST_KEY, JSON.stringify({ configKey, run }));
  }, [run, configKey]);

  // Refresco de pantalla.
  useEffect(() => {
    if (run.status !== 'running') return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [run.status]);

  // Vuelta a primer plano (llamadas, multitarea, pantalla apagada).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        setNow(Date.now());
        if (run.status === 'running') AudioEngine.resumeIfWanted();
      }
    });
    return () => sub.remove();
  }, [run.status]);

  // Pantalla siempre encendida durante el entrenamiento.
  useEffect(() => {
    if (run.status === 'running' && opts.prefs.keepAwake) {
      activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
      return () => { deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {}); };
    }
  }, [run.status, opts.prefs.keepAwake]);

  const musicOn = () => optsRef.current.music && optsRef.current.prefs.musicEnabled;
  const fxOn = () => optsRef.current.sounds && optsRef.current.prefs.fxEnabled;
  const haptic = (kind: 'light' | 'heavy' | 'success') => {
    if (!optsRef.current.prefs.haptics) return;
    if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else Haptics.impactAsync(kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  // Avisos y música según la fase.
  useEffect(() => {
    if (run.status === 'idle') { lastPhase.current = -1; finishedFired.current = false; return; }
    if (snap.status === 'finished') {
      if (!finishedFired.current) {
        finishedFired.current = true;
        if (fxOn()) AudioEngine.playFx('finish');
        haptic('success');
        if (musicOn()) AudioEngine.playMusic('finalizacion');
        if (run.status !== 'finished') setRun((r) => T.finish(r, Date.now(), snap.totalMs));
        optsRef.current.onFinish?.(run.status === 'finished' ? run.accumulatedMs : snap.totalMs);
      }
      return;
    }
    if (run.status !== 'running') return;
    if (snap.phaseIndex !== lastPhase.current) {
      const kind = snap.phase?.kind;
      const first = lastPhase.current === -1;
      lastPhase.current = snap.phaseIndex;
      lastBeepSecond.current = -1;
      if (kind === 'work') { if (fxOn()) AudioEngine.playFx('roundStart'); haptic('heavy'); }
      if (kind === 'rest' && !first) { if (fxOn()) AudioEngine.playFx('rest'); haptic('light'); }
      if (musicOn() && optsRef.current.prefs.autoMusicOnStart) {
        const amb = kind === 'prep' ? 'preparacion' : optsRef.current.prefs.ambience === 'preparacion' ? 'entrenamiento' : optsRef.current.prefs.ambience;
        if (AudioEngine.currentAmbience !== amb || !AudioEngine.isMusicPlaying) AudioEngine.playMusic(amb);
      }
    }
    // Cuenta regresiva en los últimos 3 segundos de cada fase.
    const sec = Math.ceil(snap.remainingMs / 1000);
    if (sec <= 3 && sec >= 1 && sec !== lastBeepSecond.current) {
      lastBeepSecond.current = sec;
      if (fxOn()) AudioEngine.playFx('countdown');
    }
  }, [snap.phaseIndex, snap.status, Math.ceil(snap.remainingMs / 1000), run.status]);

  const startT = useCallback(() => { finishedFired.current = false; lastPhase.current = -1; const t = Date.now(); setNow(t); setRun(T.start(t)); }, []);
  const pauseT = useCallback(() => { const t = Date.now(); setNow(t); setRun((r) => T.pause(r, t)); AudioEngine.pauseMusic(); }, []);
  const resumeT = useCallback(() => {
    const t = Date.now(); setNow(t); setRun((r) => T.resume(r, t));
    if (musicOn() && optsRef.current.prefs.autoMusicOnStart && AudioEngine.currentAmbience) AudioEngine.playMusic(AudioEngine.currentAmbience);
  }, []);
  const resetT = useCallback(() => { setRun(T.reset()); setNow(Date.now()); AudioEngine.pauseMusic(); }, []);
  const finishT = useCallback(() => { const t = Date.now(); setNow(t); setRun((r) => T.finish(r, t, T.totalDurationMs(phases))); }, [phases]);

  // Al salir de la pantalla se detiene la música.
  useEffect(() => () => AudioEngine.pauseMusic(), []);

  return { snap, run, config, phases, start: startT, pause: pauseT, resume: resumeT, reset: resetT, finish: finishT };
}
