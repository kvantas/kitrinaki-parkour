// Synthesised one-shot effects from a data table, plus the continuous scrape loop.
//
// Layer kinds: tone { type, freqs[], step, dur, vol, glide? }  (freqs play as an arpeggio, `step` s apart)
//              noise { dur, vol, filter, from, to, q? }        (filter cutoff sweeps from → to)
// Every layer may have `at` (delay in s).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const SFX = {
  coin: [{ kind: 'tone', type: 'square', freqs: [988, 1319], step: 0.07, dur: 0.16, vol: 0.22 }],
  flag: [{ kind: 'tone', type: 'square', freqs: [523, 659, 784, 1047], step: 0.07, dur: 0.14, vol: 0.18 }],
  trick: [
    { kind: 'tone', type: 'square', freqs: [523, 659, 784, 1047, 1319, 1568], step: 0.05, dur: 0.12, vol: 0.13 },
    { kind: 'tone', type: 'triangle', freqs: [262, 330, 392, 523, 659, 784], step: 0.05, dur: 0.14, vol: 0.2 },
  ],
  land: [
    { kind: 'noise', filter: 'lowpass', from: 700, to: 120, dur: 0.18, vol: 0.5 },
    { kind: 'tone', type: 'sine', freqs: [90], glide: 45, dur: 0.2, vol: 0.6 },
  ],
  explode: [
    { kind: 'noise', filter: 'lowpass', from: 3000, to: 80, dur: 1.2, vol: 0.6 },
    { kind: 'tone', type: 'sine', freqs: [80], glide: 28, dur: 1.1, vol: 0.6 },
    { kind: 'tone', type: 'sawtooth', freqs: [120], glide: 35, dur: 0.6, vol: 0.2 },
  ],
  boost: [
    { kind: 'noise', filter: 'bandpass', from: 400, to: 3200, q: 2, dur: 0.5, vol: 0.4 },
    { kind: 'tone', type: 'sawtooth', freqs: [180], glide: 620, dur: 0.35, vol: 0.1 },
  ],
  spring: [
    { kind: 'tone', type: 'triangle', freqs: [170], glide: 560, dur: 0.32, vol: 0.45 },
    { kind: 'tone', type: 'square', freqs: [340], glide: 1100, dur: 0.22, vol: 0.07 },
    { kind: 'noise', filter: 'lowpass', from: 900, to: 150, dur: 0.1, vol: 0.3 },
  ],
  piston: [
    { kind: 'noise', filter: 'lowpass', from: 2400, to: 200, dur: 0.25, vol: 0.5 },
    { kind: 'tone', type: 'square', freqs: [110], glide: 440, dur: 0.18, vol: 0.12 },
    { kind: 'tone', type: 'sine', freqs: [70], glide: 40, dur: 0.3, vol: 0.5 },
  ],
  hop: [
    { kind: 'tone', type: 'triangle', freqs: [220], glide: 520, dur: 0.18, vol: 0.35 },
    { kind: 'noise', filter: 'lowpass', from: 800, to: 150, dur: 0.08, vol: 0.25 },
  ],
  lift: [
    { kind: 'tone', type: 'sawtooth', freqs: [70], glide: 110, dur: 0.8, vol: 0.08 },
    { kind: 'noise', filter: 'bandpass', from: 300, to: 500, q: 4, dur: 0.8, vol: 0.12 },
  ],
  crumble: [
    { kind: 'noise', filter: 'bandpass', from: 700, to: 260, q: 6, dur: 0.3, vol: 0.28 },
    { kind: 'tone', type: 'sawtooth', freqs: [150], glide: 85, dur: 0.28, vol: 0.07 },
    { kind: 'noise', filter: 'highpass', from: 1500, to: 800, dur: 0.07, vol: 0.3, at: 0.18 },
  ],
  creak: [   // a timber of a rope bridge
    { kind: 'noise', filter: 'bandpass', from: 420, to: 260, q: 9, dur: 0.14, vol: 0.3 },
    { kind: 'tone', type: 'triangle', freqs: [120], glide: 88, dur: 0.12, vol: 0.28 },
    { kind: 'tone', type: 'sawtooth', freqs: [310], glide: 240, dur: 0.1, vol: 0.025 },
  ],
  snap: [    // the ropes of a rope bridge give way
    { kind: 'noise', filter: 'highpass', from: 2600, to: 700, dur: 0.12, vol: 0.5 },
    { kind: 'tone', type: 'sawtooth', freqs: [520], glide: 70, dur: 0.35, vol: 0.14 },
    { kind: 'noise', filter: 'bandpass', from: 600, to: 200, q: 4, dur: 0.6, vol: 0.4, at: 0.08 },
  ],
  sizzle: [
    { kind: 'noise', filter: 'highpass', from: 2500, to: 7000, dur: 1.1, vol: 0.28, at: 0.1 },
    { kind: 'noise', filter: 'bandpass', from: 300, to: 120, q: 3, dur: 0.8, vol: 0.35 },
  ],
  finish: [
    { kind: 'tone', type: 'square', freqs: [523, 659, 784, 659, 784, 1047], step: 0.11, dur: 0.2, vol: 0.15 },
    { kind: 'tone', type: 'triangle', freqs: [262, 330, 392, 330, 392, 523], step: 0.11, dur: 0.22, vol: 0.25 },
  ],
  click: [{ kind: 'tone', type: 'square', freqs: [880], glide: 660, dur: 0.05, vol: 0.1 }],
  lost: [
    { kind: 'tone', type: 'triangle', freqs: [392, 349, 311, 262], step: 0.2, dur: 0.3, vol: 0.3 },
    { kind: 'tone', type: 'square', freqs: [392, 349, 311, 262], step: 0.2, dur: 0.25, vol: 0.06 },
  ],
};

// Coins collected in quick succession step the pitch up by a semitone each (max 8), then reset.
export const COIN_WINDOW = 0.4;
export const coinStep = (step, secondsSinceLast) => (secondsSinceLast < COIN_WINDOW ? Math.min(step + 1, 8) : 0);
export const semitones = n => 2 ** (n / 12);

// Landing thud: silent below 2 m/s, louder and lower the harder the impact.
export function landParams(speed) {
  if (speed < 2) return null;
  return { gain: clamp((speed - 2) / 12, 0.15, 1), rate: clamp(1.3 - speed / 30, 0.7, 1.2) };
}

export class Sfx {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = out;
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Scrape: looping noise through a band-pass, faded by gain.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 1.5;
    this.scrapeGain = ctx.createGain();
    this.scrapeGain.gain.value = 0;
    src.connect(filter).connect(this.scrapeGain).connect(out);
    src.start();

    this.coinStep = 0;
    this.lastCoin = -1;
  }

  setScraping(on) {
    this.scrapeGain.gain.setTargetAtTime(on ? 0.22 : 0, this.ctx.currentTime, on ? 0.04 : 0.08);
  }

  coin() {
    const now = this.ctx.currentTime;
    this.coinStep = coinStep(this.coinStep, now - this.lastCoin);
    this.lastCoin = now;
    this.play('coin', 1, semitones(this.coinStep));
  }

  play(name, gain = 1, rate = 1) {
    const t = this.ctx.currentTime;
    for (const l of SFX[name]) {
      if (l.kind === 'noise') this.noiseLayer(l, t + (l.at ?? 0), gain);
      else l.freqs.forEach((f, i) => this.toneLayer(l, f * rate, t + (l.at ?? 0) + i * (l.step ?? 0), gain, rate));
    }
  }

  // Gain envelope: quick attack, exponential decay, then the source stops itself.
  voice(src, t, dur, vol) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(g).connect(this.out);
    return g;
  }

  toneLayer(l, f, t, gain, rate) {
    const o = this.ctx.createOscillator();
    o.type = l.type;
    o.frequency.setValueAtTime(f, t);
    if (l.glide) o.frequency.exponentialRampToValueAtTime(l.glide * rate, t + l.dur);
    this.voice(o, t, l.dur, l.vol * gain);
    o.start(t);
    o.stop(t + l.dur + 0.02);
  }

  noiseLayer(l, t, gain) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = l.filter;
    f.Q.value = l.q ?? 1;
    f.frequency.setValueAtTime(l.from, t);
    f.frequency.exponentialRampToValueAtTime(l.to, t + l.dur);
    s.connect(f);
    this.voice(f, t, l.dur, l.vol * gain);
    s.start(t, Math.random() * 0.5, l.dur + 0.02);
  }
}
