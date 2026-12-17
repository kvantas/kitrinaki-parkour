// Chiptune sequencer for SONGS: parses 16th-note step strings and schedules them
// ahead of the AudioContext clock (look-ahead pattern).

import { SONGS } from './songs.js';

const A4 = 440;
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// 'A4' → 440, 'C4' → 261.63, 'F#3', 'Bb5'.
export function noteFreq(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note: ${name}`);
  const midi = 12 * (Number(m[3]) + 1) + SEMITONE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return A4 * 2 ** ((midi - 69) / 12);
}

const tokens = str => str.split(/\s+/).filter(t => t && t !== '|');

// Melodic track → per-step array: { freq, steps } where a note starts, else null.
// '-' extends the previous note, '.' is silence.
export function parseTrack(str, steps) {
  const toks = tokens(str);
  if (toks.length !== steps) throw new Error(`expected ${steps} steps, got ${toks.length}`);
  const out = new Array(steps).fill(null);
  let cur = null;
  toks.forEach((t, i) => {
    if (t === '-') { if (cur) cur.steps++; return; }
    cur = t === '.' ? null : (out[i] = { freq: noteFreq(t), steps: 1 });
  });
  return out;
}

// Drum track → per-step 'k' | 's' | 'h' | null.
export function parseDrums(str, steps) {
  const toks = tokens(str);
  if (toks.length !== steps) throw new Error(`expected ${steps} drum steps, got ${toks.length}`);
  return toks.map(t => {
    if (t === '.') return null;
    if (!'ksh'.includes(t) || t.length !== 1) throw new Error(`bad drum: ${t}`);
    return t;
  });
}

export function parseSong(song) {
  const steps = song.bars * 16;
  return {
    name: song.name,
    stepSec: 60 / song.bpm / 4,
    steps,
    lead: parseTrack(song.lead, steps),
    bass: parseTrack(song.bass, steps),
    arp: song.arp ? parseTrack(song.arp, steps) : null,
    drums: parseDrums(song.drums, steps),
  };
}

const AHEAD = 0.12, TICK_MS = 25;
const VOL = { lead: 0.1, bass: 0.2, arp: 0.045, drum: 0.16 };

// Square wave with 25% duty as a PeriodicWave.
function pulseWave(ctx, duty = 0.25, harmonics = 32) {
  const re = new Float32Array(harmonics + 1), im = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    const k = 2 / (n * Math.PI), a = n * Math.PI * duty;
    re[n] = k * Math.sin(a) * Math.cos(a);
    im[n] = k * Math.sin(a) * Math.sin(a);
  }
  return ctx.createPeriodicWave(re, im);
}

export class Music {
  constructor(ctx, out, noise) {
    this.ctx = ctx;
    this.out = out;
    this.noise = noise;
    this.pulse = pulseWave(ctx);
    this.songs = new Map();
    this.world = null;
    this.song = null;
    this.timer = null;
    this.duck = ctx.createGain();
    this.duck.connect(out);
  }

  // Start (or keep playing) the song of a world; the old song fades out.
  play(world) {
    if (world === this.world) return;
    this.stop();
    const def = SONGS[world];
    if (!def) return;
    if (!this.songs.has(world)) this.songs.set(world, parseSong(def));
    this.world = world;
    this.song = this.songs.get(world);
    this.bus = this.ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.gain.setTargetAtTime(1, this.ctx.currentTime, 0.1);
    this.bus.connect(this.duck);
    this.step = 0;
    this.next = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.world = null;
    if (!this.bus) return;
    const old = this.bus;
    old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    setTimeout(() => old.disconnect(), 1500);
    this.bus = null;
  }

  setDucked(on) {
    this.duck.gain.setTargetAtTime(on ? 0.6 : 1, this.ctx.currentTime, 0.15);
  }

  tick() {
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.02; // timer was throttled: skip, don't burst
    while (this.next < now + AHEAD) {
      this.schedule(this.step, this.next);
      this.next += this.song.stepSec;
      this.step = (this.step + 1) % this.song.steps;
    }
  }

  schedule(i, t) {
    const s = this.song;
    if (s.lead[i]) this.note(s.lead[i], t, 'lead', 'pulse', s.stepSec);
    if (s.bass[i]) this.note(s.bass[i], t, 'bass', 'triangle', s.stepSec);
    if (s.arp?.[i]) this.note(s.arp[i], t, 'arp', 'square', s.stepSec);
    if (s.drums[i]) this[s.drums[i]](t);
  }

  note(n, t, part, wave, stepSec) {
    const end = t + n.steps * stepSec;
    const o = this.ctx.createOscillator();
    if (wave === 'pulse') o.setPeriodicWave(this.pulse); else o.type = wave;
    o.frequency.value = n.freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(VOL[part], t + 0.006);
    g.gain.setValueAtTime(VOL[part], end - 0.025);
    g.gain.linearRampToValueAtTime(0, end - 0.004);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(end);
  }

  // Drums: amplitude decays exponentially to silence over `dur`.
  env(src, t, dur, vol) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(g).connect(this.bus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  noiseSrc(t, filterType, freq, dur, vol) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    s.connect(f);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g).connect(this.bus);
    s.start(t, Math.random() * 0.5, dur + 0.02);
  }

  k(t) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    this.env(o, t, 0.2, VOL.drum * 1.8);
  }

  s(t) { this.noiseSrc(t, 'bandpass', 1800, 0.14, VOL.drum * 1.2); }

  h(t) { this.noiseSrc(t, 'highpass', 7000, 0.04, VOL.drum * 0.6); }
}
