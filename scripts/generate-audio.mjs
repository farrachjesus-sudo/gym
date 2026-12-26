#!/usr/bin/env node
/**
 * FARRACH PERFORMANCE — Generador de identidad sonora ORIGINAL.
 *
 * Sintetiza desde cero (sin muestras, sin melodías de terceros) tres bucles musicales y los
 * avisos del cronómetro. Todo el material (ritmos, progresiones, motivos) está compuesto en este
 * archivo; al ser generado por el propietario del proyecto puede distribuirse comercialmente.
 *
 * Son pistas "maqueta" de calidad funcional para la app. Para la versión final se recomienda que
 * un productor las reemplace siguiendo docs/MUSICA.md (mismos nombres de archivo).
 *
 * Uso: node scripts/generate-audio.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 22050;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'audio');
mkdirSync(OUT, { recursive: true });

// ---------- utilidades ----------
const TAU = Math.PI * 2;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
let seed = 1337;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const lpA = (fc) => 1 - Math.exp((-TAU * Math.min(fc, SR * 0.45)) / SR);
const saw = (ph) => 2 * (ph - Math.floor(ph + 0.5));

class Buf {
  constructor(seconds, wrap) { this.len = Math.round(seconds * SR); this.d = new Float32Array(this.len); this.wrap = wrap; }
  add(i, v) {
    if (this.wrap) this.d[((i % this.len) + this.len) % this.len] += v;
    else if (i >= 0 && i < this.len) this.d[i] += v;
  }
}

/** Envolvente ADSR simple (en segundos). */
function env(t, a, d, s, r, dur) {
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < dur) return s;
  const rt = t - dur;
  return rt < r ? s * (1 - rt / r) : 0;
}

// ---------- instrumentos ----------
function kick(b, at, gain = 1) {
  const n = Math.round(0.45 * SR); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 45 + 110 * Math.exp(-t * 28);
    ph += f / SR;
    const v = Math.sin(TAU * ph) * Math.exp(-t * 7) + (i < 60 ? rnd() * 0.3 * (1 - i / 60) : 0);
    b.add(at + i, Math.tanh(v * 1.6) * 0.9 * gain);
  }
}
function snare(b, at, gain = 1) {
  const n = Math.round(0.28 * SR); let hp = 0, prev = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; const x = rnd();
    hp = 0.9 * (hp + x - prev); prev = x; ph += 185 / SR;
    const v = hp * Math.exp(-t * 16) * 0.55 + Math.sin(TAU * ph) * Math.exp(-t * 30) * 0.5;
    b.add(at + i, v * gain);
  }
}
function clap(b, at, gain = 1) {
  for (const off of [0, 0.011, 0.022]) {
    const s = at + Math.round(off * SR); const n = Math.round(0.12 * SR); let hp = 0, prev = 0;
    for (let i = 0; i < n; i++) { const x = rnd(); hp = 0.95 * (hp + x - prev); prev = x; b.add(s + i, hp * Math.exp(-i / SR * 38) * 0.25 * gain); }
  }
}
function hat(b, at, open = false, gain = 1) {
  const n = Math.round((open ? 0.25 : 0.05) * SR); let hp = 0, prev = 0;
  for (let i = 0; i < n; i++) { const x = rnd(); hp = 0.5 * (hp + x - prev); prev = x; b.add(at + i, hp * Math.exp(-i / SR * (open ? 12 : 70)) * 0.22 * gain); }
}
function crash(b, at, gain = 1) {
  const n = Math.round(2.2 * SR); let hp = 0, prev = 0;
  for (let i = 0; i < n; i++) { const x = rnd(); hp = 0.7 * (hp + x - prev); prev = x; b.add(at + i, hp * Math.exp(-i / SR * 2.2) * 0.2 * gain); }
}
function timpani(b, at, midi, gain = 1) {
  const n = Math.round(1.6 * SR); const f0 = mtof(midi); let ph = 0, ph2 = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; const f = f0 * (1 + 0.04 * Math.exp(-t * 10));
    ph += f / SR; ph2 += (f * 1.5) / SR; lp += lpA(400) * (rnd() - lp);
    const v = (Math.sin(TAU * ph) + 0.35 * Math.sin(TAU * ph2)) * Math.exp(-t * 2.6) + lp * Math.exp(-t * 25) * 1.5;
    b.add(at + i, v * 0.5 * gain);
  }
}
function bass808(b, at, midi, dur, gain = 1) {
  const n = Math.round((dur + 0.1) * SR); const f = mtof(midi); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; ph += (f * (1 + 0.5 * Math.exp(-t * 40))) / SR;
    const e = env(t, 0.005, 0.25, 0.6, 0.08, dur);
    b.add(at + i, Math.tanh(Math.sin(TAU * ph) * 2.2) * e * 0.55 * gain);
  }
}
/** Sección de metales: sierras desafinadas + filtro con envolvente. */
function brass(b, at, notes, dur, gain = 1) {
  const n = Math.round((dur + 0.25) * SR);
  for (const m of notes) {
    const f = mtof(m); const ph = [0, 0, 0]; const det = [1, 1.004, 0.996]; let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR; let x = 0;
      for (let k = 0; k < 3; k++) { ph[k] += (f * det[k]) / SR; x += saw(ph[k]); }
      const e = env(t, 0.025, 0.15, 0.7, 0.2, dur);
      lp += lpA(500 + 3200 * e) * (x / 3 - lp);
      b.add(at + i, lp * e * 0.16 * gain);
    }
  }
}
/** Cuerdas sostenidas (pad orquestal). */
function strings(b, at, notes, dur, gain = 1, attack = 0.5) {
  const n = Math.round((dur + 0.8) * SR);
  for (const m of notes) {
    const f = mtof(m); const det = [1, 1.006, 0.994, 1.012]; const ph = det.map(() => (rnd() + 1) / 2); let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR; let x = 0; const vib = 1 + 0.003 * Math.sin(TAU * 5.2 * t);
      for (let k = 0; k < det.length; k++) { ph[k] += (f * det[k] * vib) / SR; x += saw(ph[k]); }
      lp += lpA(1800) * (x / det.length - lp);
      b.add(at + i, lp * env(t, attack, 0.3, 0.85, 0.7, dur) * 0.09 * gain);
    }
  }
}
/** Cuerdas cortas (spiccato) para ostinatos rítmicos. */
function pluck(b, at, midi, dur, gain = 1) {
  const n = Math.round((dur + 0.05) * SR); const f = mtof(midi); let ph = 0, ph2 = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; ph += f / SR; ph2 += (f * 1.003) / SR;
    const e = env(t, 0.006, dur * 0.6, 0.3, 0.04, dur);
    lp += lpA(900 + 2500 * e) * ((saw(ph) + saw(ph2)) / 2 - lp);
    b.add(at + i, lp * e * 0.22 * gain);
  }
}
function riser(b, at, dur, gain = 1) {
  const n = Math.round(dur * SR); let lp = 0;
  for (let i = 0; i < n; i++) { const p = i / n; lp += lpA(200 + 6000 * p * p) * (rnd() - lp); b.add(at + i, lp * p * p * 0.5 * gain); }
}
// Campana de ring: plato de acero golpeado por un martillo. Va a 44,1 kHz para conservar el brillo metálico.
const BELL_SR = 44100;
// [proporción de la fundamental, volumen, segundos que tarda en apagarse]
const BELL_PARTIALS = [[1, 1, 1.5], [1.0045, 0.7, 1.35], [1.52, 0.28, 0.8], [2.34, 0.75, 0.95], [2.352, 0.5, 0.85], [3.86, 0.5, 0.55], [3.885, 0.3, 0.5],
  [5.63, 0.34, 0.32], [7.62, 0.22, 0.2], [9.9, 0.14, 0.12], [12.4, 0.09, 0.07]];
function ringBell(b, atSec, gain = 1, f0 = 830) {
  const at = Math.round(atSec * BELL_SR); const n = b.len - at;
  BELL_PARTIALS.forEach(([r, a, decay], k) => {
    const w = (TAU * f0 * r) / BELL_SR;
    for (let i = 0; i < n; i++) { const t = i / BELL_SR; b.add(at + i, Math.sin(w * i + k * 1.3) * a * Math.exp(-t / decay) * Math.min(1, t / 0.0008) * 0.3 * gain); }
  });
  // golpe seco del martillo
  let hp = 0, prev = 0;
  for (let i = 0; i < 0.03 * BELL_SR; i++) { const x = rnd(); hp = 0.6 * (hp + x - prev); prev = x; b.add(at + i, hp * Math.exp((-i / BELL_SR) * 260) * 0.8 * gain); }
}
/** Golpes de campana en los segundos indicados; el último queda resonando y se apaga sin corte. */
function ringBells(name, times, seconds) {
  const b = new Buf(0, false); b.len = Math.round(seconds * BELL_SR); b.d = new Float32Array(b.len);
  times.forEach((t, i) => ringBell(b, t, i === times.length - 1 ? 1 : 0.85));
  const fade = Math.round(0.5 * BELL_SR);
  for (let i = 0; i < fade; i++) b.d[b.len - 1 - i] *= i / fade;
  writeWav(name, master(b, 1.15, -0.5), BELL_SR);
}
function tone(b, at, f, dur, gain = 1) {
  const n = Math.round(dur * SR); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; ph += f / SR;
    const e = Math.min(1, t / 0.004) * Math.min(1, (dur - t) / 0.02);
    b.add(at + i, (Math.sin(TAU * ph) * 0.8 + 0.2 * Math.sign(Math.sin(TAU * ph))) * e * 0.6 * gain);
  }
}

// ---------- salida ----------
function master(buf, drive = 1.2, peakDb = -1) {
  const d = buf.d; let peak = 0;
  for (let i = 0; i < d.length; i++) { d[i] = Math.tanh(d[i] * drive); peak = Math.max(peak, Math.abs(d[i])); }
  const g = Math.pow(10, peakDb / 20) / (peak || 1);
  for (let i = 0; i < d.length; i++) d[i] *= g;
  return buf;
}
function writeWav(name, buf, sr = SR) {
  const d = buf.d; const data = Buffer.alloc(d.length * 2);
  for (let i = 0; i < d.length; i++) data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24);
  h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(join(OUT, name), Buffer.concat([h, data]));
  console.log(`✓ ${name}  ${(d.length / sr).toFixed(1)} s`);
}

// Notas (MIDI) — Re menor: D2=38, D3=50, D4=62
const D = 38, F = 41, G = 43, A = 45, Bb = 46, C = 48;

// ===== 1. MODO PREPARACIÓN — tensión cinematográfica progresiva, 84 BPM, 8 compases =====
{
  const bpm = 84, beat = 60 / bpm, bar = beat * 4, bars = 8;
  const b = new Buf(bar * bars, true);
  const S = (bt) => Math.round(bt * beat * SR);
  const chords = [[50, 53, 57], [50, 53, 57], [46, 50, 53], [46, 50, 53], [43, 46, 50], [43, 46, 50], [45, 49, 52], [45, 49, 52]];
  for (let k = 0; k < bars; k++) {
    const t0 = k * 4; const lvl = 0.5 + (k / bars) * 0.6;
    strings(b, S(t0), chords[k].concat(chords[k][0] - 12), bar * 0.98, lvl, 0.9);
    // Latido: lub-dub
    kick(b, S(t0), 0.75 * lvl); kick(b, S(t0 + 0.5), 0.45 * lvl);
    kick(b, S(t0 + 2), 0.75 * lvl); kick(b, S(t0 + 2.5), 0.45 * lvl);
    if (k >= 2) timpani(b, S(t0), chords[k][0] - 24 + 12, 0.7 * lvl);
    if (k >= 4) {
      const roots = [D, D, Bb, Bb, G, G, A, A];
      for (let e = 0; e < 8; e++) pluck(b, S(t0 + e * 0.5), roots[k] + 12 + (e % 4 === 3 ? 7 : 0), beat * 0.4, 0.7 * lvl);
      for (let e = 0; e < 4; e++) hat(b, S(t0 + e + 0.5), false, 0.6);
    }
  }
  for (let r = 0; r < 8; r++) timpani(b, S(28 + r * 0.5), A - 12 + 12, 0.25 + r * 0.08);
  riser(b, S(28), bar, 0.8);
  writeWav('music_preparacion.wav', master(b, 1.3));
}

// ===== 2. MODO ENTRENAMIENTO — hip-hop cinematográfico, 92 BPM, 8 compases =====
{
  const bpm = 92, beat = 60 / bpm, bar = beat * 4, bars = 8;
  const b = new Buf(bar * bars, true);
  const S = (bt) => Math.round(bt * beat * SR);
  const prog = [[D, [62, 65, 69]], [D, [62, 65, 69]], [Bb, [58, 62, 65]], [C, [60, 64, 67]],
                [D, [62, 65, 69]], [D, [62, 65, 69]], [G, [55, 58, 62]], [A, [57, 61, 64]]];
  for (let k = 0; k < bars; k++) {
    const t0 = k * 4; const [root, chord] = prog[k];
    // Batería boom-bap contundente
    kick(b, S(t0)); kick(b, S(t0 + 0.75), 0.7); kick(b, S(t0 + 2.5)); if (k % 2) kick(b, S(t0 + 3.25), 0.6);
    snare(b, S(t0 + 1)); clap(b, S(t0 + 1)); snare(b, S(t0 + 3)); clap(b, S(t0 + 3));
    for (let h = 0; h < 8; h++) hat(b, S(t0 + h * 0.5 + (h % 2 ? 0.06 : 0)), h === 7 && k % 4 === 3, h % 2 ? 0.6 : 1);
    // 808 profundo
    bass808(b, S(t0), root, beat * 0.7); bass808(b, S(t0 + 0.75), root, beat * 1.4, 0.85);
    bass808(b, S(t0 + 2.5), root + (k % 2 ? 7 : 0), beat * 1.2, 0.9);
    // Metales: golpes en 1 y en el "y" del 2
    brass(b, S(t0), chord, beat * 0.45, 1.1); brass(b, S(t0 + 1.5), chord, beat * 0.35, 0.8);
    // Cuerdas energéticas: ostinato a semicorcheas en la segunda mitad
    if (k >= 4) for (let s = 0; s < 16; s++) pluck(b, S(t0 + s * 0.25), chord[s % 3] - 12 + (s % 8 === 7 ? 12 : 0), beat * 0.2, 0.55);
    strings(b, S(t0), [chord[0] - 12, chord[1] - 12], bar * 0.95, 0.5, 0.3);
  }
  timpani(b, S(0), 50, 1); timpani(b, S(16), 50, 1); crash(b, S(0), 0.6);
  riser(b, S(30), beat * 2, 0.6);
  writeWav('music_entrenamiento.wav', master(b, 1.4));
}

// ===== 3. MODO FINALIZACIÓN — épica instrumental de victoria, 76 BPM, Si♭ mayor, 8 compases =====
{
  const bpm = 76, beat = 60 / bpm, bar = beat * 4, bars = 8;
  const b = new Buf(bar * bars, true);
  const S = (bt) => Math.round(bt * beat * SR);
  // Bb – F/A – Gm – Eb – Bb/D – Eb – F – Bb
  const chords = [[58, 62, 65], [57, 60, 65], [55, 58, 62], [55, 58, 63], [58, 62, 65], [55, 58, 63], [57, 60, 65], [58, 62, 65]];
  const bassN = [34, 33, 31, 39, 38, 39, 41, 34];
  for (let k = 0; k < bars; k++) {
    const t0 = k * 4; const swell = 0.7 + 0.3 * Math.sin((k / bars) * Math.PI);
    strings(b, S(t0), chords[k].concat([chords[k][0] + 12]), bar * 0.98, swell, 0.6);
    strings(b, S(t0), [bassN[k] + 12], bar * 0.98, 0.8, 0.4);
    bass808(b, S(t0), bassN[k], beat * 3.5, 0.6);
    kick(b, S(t0), 0.9); snare(b, S(t0 + 2), 0.8); clap(b, S(t0 + 2), 0.6);
    if (k % 2 === 1) kick(b, S(t0 + 3.5), 0.5);
    for (let h = 0; h < 4; h++) hat(b, S(t0 + h + 0.5), false, 0.5);
    if (k === 0 || k === 4) { timpani(b, S(t0), 46, 1); crash(b, S(t0), 0.7); }
  }
  // Motivo de metales original (grados: 5-6-5-3 | 4-3-2-1 ... en Si♭)
  const motif = [[0, 65, 1], [1, 67, 0.5], [1.5, 65, 0.5], [2, 62, 2], [4, 63, 1], [5, 62, 1], [6, 60, 1], [7, 58, 1],
                 [8, 62, 1], [9, 63, 0.5], [9.5, 65, 0.5], [10, 67, 2], [12, 65, 1], [13, 67, 1], [14, 69, 1], [15, 70, 1]];
  for (const rep of [0, 16]) for (const [t, m, d] of motif) brass(b, S(rep + t), [m, m - 12], beat * d * 0.9, rep ? 1.1 : 0.85);
  for (let r = 0; r < 8; r++) timpani(b, S(30 + r * 0.25), 46, 0.3 + r * 0.08);
  writeWav('music_finalizacion.wav', master(b, 1.25));
}

// ===== AVISOS DEL CRONÓMETRO (independientes de la música) =====
{ const b = new Buf(0.2, false); tone(b, 0, 1046, 0.16); writeWav('fx_countdown.wav', master(b, 1, -0.5)); }
// Como en el ring: un golpe para empezar, tres para terminar el asalto y una serie larga al final del entrenamiento.
ringBells('fx_round_start.wav', [0], 3);
ringBells('fx_rest.wav', [0, 0.27, 0.54], 3);
ringBells('fx_finish.wav', [0, 0.27, 0.54, 1.25, 1.52, 1.79], 5);
