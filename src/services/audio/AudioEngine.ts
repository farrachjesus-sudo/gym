/**
 * Motor de audio con DOS canales independientes:
 *  - Música (bucle del ambiente seleccionado) con su propio volumen.
 *  - Avisos del cronómetro, con su propio volumen. Cuando suena un aviso, la música baja
 *    momentáneamente ("ducking") para que el aviso se oiga con claridad.
 * Gestiona el foco de audio de Android: otras apps bajan su volumen y, si una llamada interrumpe,
 * el sistema pausa la reproducción; el cronómetro sigue siendo correcto porque se basa en tiempo real.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioSource } from 'expo-audio';
import { AMBIENCES, type Ambience, type MusicSettings } from '../../domain/models';
import { FX, TRACKS, type Fx } from './tracks';

/** Lo que suena en cada ambiente: la pista original o la que eligió el entrenador. */
export interface TrackInfo { title: string; subtitle: string; custom: boolean }

const DUCK_RATIO = 0.25;
const DUCK_MS = 900;

class AudioEngineImpl {
  private music: AudioPlayer | null = null;
  private fx = new Map<Fx, AudioPlayer>();
  private ambience: Ambience | null = null;
  private musicVolume = 0.6;
  private fxVolume = 1;
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private configured = false;
  private wantsMusic = false;
  private listeners = new Set<() => void>();
  private sources: Record<Ambience, AudioSource> = { preparacion: TRACKS.preparacion.source, entrenamiento: TRACKS.entrenamiento.source, finalizacion: TRACKS.finalizacion.source };
  private keys: Record<Ambience, string> = { preparacion: '', entrenamiento: '', finalizacion: '' };
  private titles: Record<Ambience, string> = { preparacion: '', entrenamiento: '', finalizacion: '' };
  private loadedKey = '';
  private enabled = true;

  /**
   * Aplica la música que eligió el entrenador. `resolve` convierte la fuente guardada en una dirección
   * reproducible (o null si no es válida, y entonces suena la pista original).
   */
  applySettings(m: MusicSettings, resolve: (source: string) => string | null) {
    for (const a of AMBIENCES) {
      const t = m.tracks[a];
      const uri = t.source ? resolve(t.source) : null;
      this.sources[a] = uri ? { uri } : TRACKS[a].source;
      this.keys[a] = uri ?? '';
      this.titles[a] = uri ? t.title : '';
    }
    this.enabled = m.enabled;
    if (!this.enabled) { this.pauseMusic(); return; }
    // Si cambió la pista del ambiente que suena, se cambia al momento.
    if (this.music && this.ambience && this.loadedKey !== this.keys[this.ambience]) {
      this.loadedKey = this.keys[this.ambience];
      this.music.replace(this.sources[this.ambience]);
      this.music.loop = true;
      if (this.wantsMusic) this.music.play();
    }
    this.emit();
  }

  /** false si el entrenador desactivó la música para todos. */
  get musicAllowed() { return this.enabled; }

  trackInfo(a: Ambience): TrackInfo {
    const t = TRACKS[a];
    if (this.keys[a]) return { title: t.title, subtitle: this.titles[a] || 'Música elegida por tu entrenador', custom: true };
    return { title: t.title, subtitle: `${t.subtitle} · ${t.bpm} BPM`, custom: false };
  }

  /** Notifica cambios (reproduciendo / ambiente) a la interfaz. */
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  private emit() { this.listeners.forEach((l) => l()); }

  async configure() {
    if (this.configured) return;
    this.configured = true;
    try {
      await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers', shouldPlayInBackground: false });
    } catch (e) {
      console.warn('Audio mode', e);
    }
    (Object.keys(FX) as Fx[]).forEach((k) => {
      try { this.fx.set(k, createAudioPlayer(FX[k])); } catch (e) { console.warn('FX', k, e); }
    });
  }

  private ensureMusic(ambience: Ambience) {
    if (!this.music) {
      this.music = createAudioPlayer(this.sources[ambience]);
      this.music.loop = true;
      this.loadedKey = this.keys[ambience];
    } else if (this.ambience !== ambience || this.loadedKey !== this.keys[ambience]) {
      this.music.replace(this.sources[ambience]);
      this.music.loop = true;
      this.loadedKey = this.keys[ambience];
    }
    this.ambience = ambience;
    this.music.volume = this.musicVolume;
    this.emit();
  }

  async playMusic(ambience: Ambience) {
    await this.configure();
    if (!this.enabled) return;
    this.wantsMusic = true;
    this.ensureMusic(ambience);
    this.music!.play();
    this.emit();
  }

  pauseMusic() {
    this.wantsMusic = false;
    this.music?.pause();
    this.emit();
  }

  /** Cambia de ambiente manteniendo el estado (si sonaba, sigue sonando). */
  async switchAmbience(ambience: Ambience) {
    const playing = this.wantsMusic;
    await this.configure();
    this.ensureMusic(ambience);
    if (playing) this.music!.play();
  }

  get isMusicPlaying() { return this.wantsMusic; }
  get currentAmbience() { return this.ambience; }

  setMusicVolume(v: number) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.music && !this.duckTimer) this.music.volume = this.musicVolume;
  }
  setFxVolume(v: number) {
    this.fxVolume = Math.max(0, Math.min(1, v));
  }

  async playFx(kind: Fx) {
    await this.configure();
    const p = this.fx.get(kind);
    if (!p) return;
    // Ducking: la música baja para que el aviso se oiga claramente.
    if (this.music && this.wantsMusic) {
      this.music.volume = this.musicVolume * DUCK_RATIO;
      if (this.duckTimer) clearTimeout(this.duckTimer);
      this.duckTimer = setTimeout(() => {
        this.duckTimer = null;
        if (this.music) this.music.volume = this.musicVolume;
      }, kind === 'finish' || kind === 'roundStart' ? DUCK_MS * 2 : DUCK_MS);
    }
    p.volume = this.fxVolume;
    try {
      await p.seekTo(0);
    } catch { /* ignore */ }
    p.play();
  }

  /** Llamar cuando la app vuelve a primer plano (p. ej. tras una llamada). */
  resumeIfWanted() {
    if (this.enabled && this.wantsMusic && this.music && !this.music.playing) this.music.play();
  }

  stopAll() {
    this.pauseMusic();
    this.fx.forEach((p) => p.pause());
  }
}

export const AudioEngine = new AudioEngineImpl();
