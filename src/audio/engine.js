// Continuous engine voice: two detuned oscillators + a little noise through a low-pass.
// Pitch follows the wheel speed; gas opens the filter and raises the volume.

export const IDLE_HZ = 45, TOP_HZ = 180;

// Wheel speed (rad/s) → engine pitch; slow motion lowers it.
export function enginePitch(wheelW, maxW, timeScale = 1) {
  const frac = Math.min(1, Math.abs(wheelW) / maxW);
  return (IDLE_HZ + (TOP_HZ - IDLE_HZ) * frac) * (0.5 + 0.5 * timeScale);
}

const SMOOTH = 0.06; // setTargetAtTime time constant, s

export class Engine {
  constructor(ctx, out, noise) {
    this.ctx = ctx;
    this.oscs = ['sawtooth', 'square'].map(type => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = IDLE_HZ;
      return o;
    });
    this.oscs[1].detune.value = 14;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 300;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    const mix = ctx.createGain();
    mix.gain.value = 0.5;
    const hiss = ctx.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.06;
    for (const o of this.oscs) o.connect(mix);
    hiss.connect(hissGain).connect(mix);
    mix.connect(this.filter).connect(this.gain).connect(out);
    this.oscs.forEach(o => o.start());
    hiss.start();
  }

  // active=false fades the engine out (explosion, finish, hidden page).
  update(car, active, timeScale) {
    const t = this.ctx.currentTime;
    const drive = car.wheels.filter(w => w.drive);
    const w = drive.reduce((s, x) => s + x.body.w, 0) / (drive.length || 1);
    const maxW = car.spec.engine.maxWheelSpeed;
    const gas = car.input.gas;
    const f = enginePitch(w, maxW, timeScale);
    this.oscs.forEach(o => o.frequency.setTargetAtTime(f, t, SMOOTH));
    this.filter.frequency.setTargetAtTime(250 + 1200 * Math.min(1, Math.abs(w) / maxW) + (gas ? 600 : 0), t, SMOOTH);
    this.gain.gain.setTargetAtTime(active ? (gas ? 0.22 : 0.09) : 0, t, active ? SMOOTH : 0.15);
  }
}
