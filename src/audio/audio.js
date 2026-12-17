// Audio facade: lazy AudioContext (browsers need a user gesture), buses, settings, wiring helpers.
// Every method is a safe no-op while the context is unavailable.

import { Sfx, landParams } from './sfx.js';
import { Engine } from './engine.js';
import { Music } from './music.js';

const KEY = 'kitrinaki.audio';
const DEFAULTS = { muted: false, master: 0.8, music: 0.6, sfx: 0.9 };

// Step 6 moves this into the real save.
const storage = {
  load() {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...DEFAULTS }; }
  },
  save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
  },
};

export class GameAudio {
  constructor() {
    this.settings = storage.load();
    this.ctx = null;
    this.world = null;
    this.prevState = null;
    this.onChange = () => {};   // called after mute/volume changes (UI hook)
    const init = () => {
      this.init();
      removeEventListener('keydown', init);
      removeEventListener('pointerdown', init);
    };
    addEventListener('keydown', init);
    addEventListener('pointerdown', init);
    // Hidden tab: pause all sound (timers are throttled there anyway).
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }

  init() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.connect(comp);
      this.bus = {};
      for (const name of ['sfx', 'music', 'engine']) {
        this.bus[name] = ctx.createGain();
        this.bus[name].connect(this.master);
      }
      this.sfx = new Sfx(ctx, this.bus.sfx);
      this.engine = new Engine(ctx, this.bus.engine, this.sfx.noise);
      this.music = new Music(ctx, this.bus.music, this.sfx.noise);
      this.apply();
      ctx.resume();
      if (this.world != null) this.music.play(this.world);
    } catch {
      this.ctx = null;
    }
  }

  apply() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, t, 0.03);
    this.bus.music.gain.setTargetAtTime(s.music, t, 0.03);
    this.bus.sfx.gain.setTargetAtTime(s.sfx, t, 0.03);
  }

  set(changes) {
    Object.assign(this.settings, changes);
    storage.save(this.settings);
    this.apply();
    this.onChange();
  }

  toggleMute() { this.set({ muted: !this.settings.muted }); }

  playMusic(world) {
    this.world = world;
    this.music?.play(world);
  }

  click() { this.sfx?.play('click'); }

  // Per frame, after the physics steps: pass the drained run events.
  handle(events) {
    const s = this.sfx;
    if (!s) return;
    for (const e of events) {
      if (e.type === 'coin') s.coin();
      else if (e.type === 'land') {
        const p = landParams(e.speed);
        if (p) s.play('land', p.gain, p.rate);
      } else if (['flag', 'trick', 'explode', 'finish'].includes(e.type)) s.play(e.type);
    }
  }

  // Per frame: engine, scrape loop, music ducking and the «lost» sting.
  update(run, timeScale, scraping) {
    if (!this.ctx) return;
    const state = run.state;
    this.engine.update(run.car, state === 'playing' && !document.hidden, timeScale);
    this.sfx.setScraping(scraping && state === 'playing');
    this.music.setDucked(state === 'exploding' || state === 'lost');
    if (state === 'lost' && this.prevState !== 'lost') this.sfx.play('lost');
    this.prevState = state;
  }
}
