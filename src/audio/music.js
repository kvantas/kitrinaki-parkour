// Chiptune sequencer for SONGS: turns the step strings of songs.js into notes and schedules them
// ahead of the AudioContext clock (look-ahead pattern).

import { SONGS } from './songs.js';

const A4 = 440;
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const sharp = s => (s === '#' ? 1 : s === 'b' ? -1 : 0);
const midiFreq = midi => A4 * 2 ** ((midi - 69) / 12);

function noteMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note: ${name}`);
  return 12 * (Number(m[3]) + 1) + SEMITONE[m[1]] + sharp(m[2]);
}

// 'A4' → 440, 'C4' → 261.63, 'F#3', 'Bb5'.
export const noteFreq = name => midiFreq(noteMidi(name));

// 'Am', 'F#', 'G7', 'Bdim' → semitones of its tones above C (the root first, may pass 12).
const CHORD_TONES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6], sus4: [0, 5, 7] };
export function chordTones(name) {
  const m = /^([A-G])([#b]?)(m7|maj7|m|7|dim|sus4)?$/.exec(name);
  if (!m) throw new Error(`bad chord: ${name}`);
  return CHORD_TONES[m[3] ?? ''].map(t => t + SEMITONE[m[1]] + sharp(m[2]));
}

const tokens = str => str.split(/\s+/).filter(t => t && t !== '|');

// n-th tone of a chord counted upwards from the lowest root at or above `low` (a midi number).
function chordTone(chord, n, low) {
  const root = chord[0] + 12 * Math.ceil((low - chord[0]) / 12);
  return root + chord[n % chord.length] - chord[0] + 12 * Math.floor(n / chord.length);
}

// Melodic track → per-step array: { freq, steps, accent?, from?, more? } where a note starts, else null.
// Token syntax: see songs.js. `chords` (one per step) and `low` are needed for chord tokens only.
export function parseTrack(str, steps, chords = null, low = 60) {
  const toks = tokens(str);
  if (toks.length !== steps) throw new Error(`expected ${steps} steps, got ${toks.length}`);
  const out = new Array(steps).fill(null);
  let cur = null, last = null;
  toks.forEach((t, i) => {
    if (t === '-') { if (cur) cur.steps++; return; }
    if (t === '.') { cur = null; return; }
    const [, slide, body, accent] = /^(~?)(.*?)(!?)$/.exec(t);
    const relative = /^(\d|\*)$/.test(body);
    if (relative && !chords) throw new Error(`${t}: the section has no chords`);
    const midis = body === '*' ? chords[i].map((_, n) => chordTone(chords[i], n, low))
      : [relative ? chordTone(chords[i], Number(body), low) : noteMidi(body)];
    cur = out[i] = { freq: midiFreq(midis[0]), steps: 1 };
    if (midis.length > 1) cur.more = midis.slice(1).map(midiFreq);
    if (accent) cur.accent = true;
    if (slide && last) cur.from = last.freq;
    last = cur;
  });
  return out;
}

// Drum track → per-step string of drum letters or null.
const DRUMS = 'kshotcp';
export function parseDrums(str, steps) {
  const toks = tokens(str);
  if (toks.length !== steps) throw new Error(`expected ${steps} drum steps, got ${toks.length}`);
  return toks.map(t => {
    if (t === '.') return null;
    if ([...t].some(d => !DRUMS.includes(d))) throw new Error(`bad drum: ${t}`);
    return t;
  });
}

// A pattern shorter than its section is repeated to fill it.
function fill(str, steps) {
  const n = tokens(str).length;
  return n && steps % n === 0 ? Array(steps / n).fill(str).join(' ') : str;
}

export const PARTS = ['lead', 'harm', 'chord', 'arp', 'bass'];

// Default instruments (a song's `sound` overrides single values).
//   wave: pulse12 | pulse25 | square | triangle | sine | sawtooth · vol
//   attack, decay (s), sustain (0..1 of vol), release (s after the note's end)
//   gap: s of silence kept before the next note · vibrato: cents, on notes held long enough
//   pan: −1..1 · echo: 0..1 sent to the echo · low: lowest root for chord tokens
const SOUND = {
  lead: { wave: 'pulse25', vol: 0.1 },
  harm: { wave: 'pulse12', vol: 0.05 },
  chord: { wave: 'square', vol: 0.03 },
  arp: { wave: 'square', vol: 0.045 },
  bass: { wave: 'triangle', vol: 0.2, low: 'F2' },
};
const PLAIN = { attack: 0.006, decay: 0, sustain: 1, release: 0.016, gap: 0.02, vibrato: 0, pan: 0, echo: 0, low: 'C4' };

// Song data → playable song: every part flattened to one array over all steps.
export function parseSong(song) {
  const sound = Object.fromEntries(PARTS.map(p => [p, { ...PLAIN, ...SOUND[p], ...song.sound?.[p] }]));
  const sections = song.sections ?? { A: song };
  const order = song.sections ? tokens(song.order) : ['A'];
  const parsed = Object.fromEntries(Object.entries(sections).map(([key, sec]) => {
    const steps = sec.bars * 16, names = sec.chords ? tokens(sec.chords) : [];
    if (steps % (names.length || 1)) throw new Error(`section ${key}: ${names.length} chords do not divide ${steps} steps`);
    const tones = names.map(chordTones);
    const chords = names.length ? Array.from({ length: steps }, (_, i) => tones[Math.floor(i * names.length / steps)]) : null;
    const out = { steps, chords: chords ?? new Array(steps).fill(null), drums: parseDrums(fill(sec.drums ?? '.', steps), steps) };
    for (const p of PARTS) out[p] = sec[p] ? parseTrack(fill(sec[p], steps), steps, chords, noteMidi(sound[p].low)) : new Array(steps).fill(null);
    return [key, out];
  }));
  const join = part => order.flatMap(key => {
    if (!parsed[key]) throw new Error(`unknown section: ${key}`);
    return parsed[key][part];
  });
  const drums = join('drums');
  return {
    name: song.name, key: song.key ?? 'C', level: 10 ** ((song.level ?? 0) / 20), sound, drums,
    stepSec: 60 / song.bpm / 4, swing: song.swing ?? 0, steps: drums.length,
    loopStart: song.intro ? parsed[order[0]].steps : 0,    // the intro plays once
    chords: join('chords'),
    ...Object.fromEntries(PARTS.map(p => [p, join(p)])),
  };
}

// Length of step i in seconds: swing makes the first half of every beat longer than the second.
export const stepLength = (song, i) => song.stepSec * (i % 4 < 2 ? 1 + song.swing : 1 - song.swing);

const AHEAD = 0.12, TICK_MS = 25;
const ACCENT = 1.35, DRUM_VOL = 0.16;
const ECHO = { steps: 3, feedback: 0.32, cutoff: 2600, level: 0.5 };   // 3 steps = a dotted eighth
// How loud each layer plays when the car is slow (1 = as at full speed), and how the whole mix is
// muffled: cutoff of the low-pass (Hz) and volume.
const CALM = { drums: 0.3, arp: 0.35, harm: 0.5, chord: 0.8 };
const MOODS = { open: [18000, 1], slowmo: [1100, 0.95], paused: [480, 0.6], sting: [9000, 0.35] };
const VIBRATO = { hz: 5.6, delay: 0.16, minSec: 0.3 };

// Pulse wave with the given duty cycle as a PeriodicWave.
function pulseWave(ctx, duty, harmonics = 32) {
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
    this.waves = { pulse12: pulseWave(ctx, 0.125), pulse25: pulseWave(ctx, 0.25) };
    this.songs = new Map();
    this.world = null;
    this.song = null;
    this.timer = null;
    this.duck = ctx.createGain();
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = MOODS.open[0];
    this.duck.connect(this.muffle).connect(out);
    this.mood = 'open';
    this.lively = true;
  }

  // Start (or keep playing) a song (a key of SONGS); the old song fades out.
  play(world) {
    if (world === this.world) return;
    this.stop();
    const def = SONGS[world];
    if (!def) return;
    if (!this.songs.has(world)) this.songs.set(world, parseSong(def));
    this.world = world;
    this.begin(this.songs.get(world));
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  // Set up the buses of a parsed song and rewind to its first step.
  begin(song) {
    const { ctx } = this;
    this.song = song;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.gain.setTargetAtTime(song.level, ctx.currentTime, 0.1);
    this.bus.connect(this.duck);
    const delay = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter(), level = ctx.createGain();
    delay.delayTime.value = Math.min(1, song.stepSec * ECHO.steps);
    back.gain.value = ECHO.feedback;
    soft.type = 'lowpass'; soft.frequency.value = ECHO.cutoff;
    level.gain.value = ECHO.level;
    delay.connect(soft); soft.connect(back).connect(delay); soft.connect(level).connect(this.bus);
    this.parts = { drums: ctx.createGain() };
    this.parts.drums.connect(this.bus);
    this.nodes = [delay, back, soft, level, this.parts.drums];
    for (const p of PARTS) {
      const { pan, echo } = song.sound[p], input = this.parts[p] = ctx.createGain();
      this.nodes.push(input);
      if (pan && ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        input.connect(panner).connect(this.bus);
        this.nodes.push(panner);
      } else input.connect(this.bus);
      if (echo) {
        const send = ctx.createGain();
        send.gain.value = echo;
        input.connect(send).connect(delay);
        this.nodes.push(send);
      }
    }
    this.step = 0;
    this.next = ctx.currentTime + 0.05;
    this.setLively(this.lively, true);
  }

  // Layers for a slow (false) or fast (true) car, faded in from the next beat.
  setLively(on, now = false) {
    if (on === this.lively && !now) return;
    this.lively = on;
    if (!this.bus) return;
    const t = now ? this.ctx.currentTime : this.next + ((4 - this.step % 4) % 4) * this.song.stepSec;
    for (const [part, calm] of Object.entries(CALM)) {
      const g = this.parts[part].gain;
      if (now) g.value = on ? 1 : calm; else g.setTargetAtTime(on ? 1 : calm, t, on ? 0.12 : 0.5);
    }
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.world = null;
    if (!this.bus) return;
    const old = [this.bus, ...this.nodes];
    this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    setTimeout(() => old.forEach(n => n.disconnect()), 1500);
    this.bus = null;
  }

  // 'open' | 'slowmo' | 'paused' (muffled) | 'sting' (quiet under a jingle or an explosion)
  setMood(mood) {
    if (mood === this.mood) return;
    const t = this.ctx.currentTime, ease = mood === 'open' ? 0.2 : 0.07, [cutoff, volume] = MOODS[this.mood = mood];
    this.muffle.frequency.setTargetAtTime(cutoff, t, ease);
    this.duck.gain.setTargetAtTime(volume, t, ease);
  }

  // Semitones from C (−5..6) to the key of the song, to tune the jingles.
  get key() { return this.song ? ((SEMITONE[this.song.key[0]] + sharp(this.song.key[1]) + 5) % 12) - 5 : 0; }

  tick() {
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.02; // timer was throttled: skip, don't burst
    this.scheduleUntil(now + AHEAD);
  }

  scheduleUntil(time) {
    while (this.next < time) {
      this.schedule(this.step, this.next);
      this.next += stepLength(this.song, this.step);
      if (++this.step === this.song.steps) this.step = this.song.loopStart;
    }
  }

  schedule(i, t) {
    const s = this.song;
    for (const p of PARTS) {
      const n = s[p][i];
      if (!n) continue;
      let dur = 0;
      for (let k = 0; k < n.steps; k++) dur += stepLength(s, i + k);
      this.note(n, t, dur, p);
    }
    for (const d of s.drums[i] ?? '') this[d](t);
  }

  note(n, t, dur, part) {
    const { ctx } = this, v = this.song.sound[part];
    const vol = v.vol * (n.accent ? ACCENT : 1);
    const end = Math.max(t + v.attack + 0.01, t + dur - v.gap), stop = end + v.release;
    // attack → decay towards the sustain level (cut short by the note's end) → release
    const peak = t + v.attack, settled = Math.min(end, peak + v.decay);
    const level = v.decay ? vol * (1 - (1 - v.sustain) * (settled - peak) / v.decay) : vol * v.sustain;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v.decay ? vol : level, peak);
    if (settled > peak) g.gain.linearRampToValueAtTime(level, settled);
    g.gain.setValueAtTime(level, end);
    g.gain.linearRampToValueAtTime(0, stop);
    g.connect(this.parts[part]);

    let shake = null;
    if (v.vibrato && dur > VIBRATO.minSec) {
      const lfo = ctx.createOscillator();
      shake = ctx.createGain();
      lfo.frequency.value = VIBRATO.hz;
      shake.gain.setValueAtTime(0, t);
      shake.gain.setValueAtTime(0, t + VIBRATO.delay);
      shake.gain.linearRampToValueAtTime(v.vibrato, t + VIBRATO.delay + 0.2);
      lfo.connect(shake);
      lfo.start(t);
      lfo.stop(stop);
    }
    for (const freq of [n.freq, ...(n.more ?? [])]) {
      const o = ctx.createOscillator();
      if (this.waves[v.wave]) o.setPeriodicWave(this.waves[v.wave]); else o.type = v.wave;
      o.frequency.setValueAtTime(n.from ?? freq, t);
      if (n.from) o.frequency.exponentialRampToValueAtTime(freq, t + Math.min(0.07, dur / 2));
      shake?.connect(o.detune);
      o.connect(g);
      o.start(t);
      o.stop(stop);
    }
  }

  // Drums: amplitude decays exponentially to silence over `dur`.
  env(src, t, dur, vol) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol * DRUM_VOL, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(g).connect(this.parts.drums);
  }

  drop(t, from, to, sweep, dur, vol) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + sweep);
    this.env(o, t, dur, vol);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hiss(t, filterType, freq, dur, vol) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    this.env(s.connect(f), t, dur, vol);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  k(t) { this.drop(t, 150, 45, 0.12, 0.2, 1.8); }
  s(t) { this.hiss(t, 'bandpass', 1800, 0.14, 1.2); }
  h(t) { this.hiss(t, 'highpass', 7000, 0.04, 0.6); }
  o(t) { this.hiss(t, 'highpass', 6500, 0.2, 0.45); }
  t(t) { this.drop(t, 210, 95, 0.16, 0.22, 1.1); }
  c(t) { this.hiss(t, 'highpass', 4200, 0.9, 0.55); }
  p(t) { for (const d of [0, 0.011, 0.024]) this.hiss(t + d, 'bandpass', 1300, d === 0.024 ? 0.13 : 0.02, 0.8); }
}
