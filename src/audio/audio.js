// Audio facade: lazy AudioContext (browsers need a user gesture), buses, settings, wiring helpers.
// Every method is a safe no-op while the context is unavailable.

import { Sfx, landParams, semitones } from './sfx.js';
import { Engine } from './engine.js';
import { Music } from './music.js';

const FAST = 7, SLOW = 4, CALM_AFTER = 2.5;   // m/s at which the music gets lively, and calms down after s
const STING = 1.6;                            // s the music stays quiet under the finish jingle

export class GameAudio {
  // settings: the save's settings object (shared); onSave is called after every change.
  constructor(settings, onSave = () => {}) {
    this.settings = settings;
    this.onSave = onSave;
    this.ctx = null;
    this.world = null;
    this.prevState = null;
    this.lastCrumble = -1;
    this.lastCreak = -1;
    this.slowFor = 0;
    this.stingUntil = 0;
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
    this.onSave();
    this.apply();
    this.onChange();
  }

  toggleMute() { this.set({ muted: !this.settings.muted }); }

  playMusic(world) {
    this.world = world;
    this.music?.play(world);
  }

  click() { this.sfx?.play('click'); }
  fanfare() { this.sfx?.play('trick'); }

  // Per frame, after the physics steps: pass the drained run events.
  handle(events) {
    const s = this.sfx;
    if (!s) return;
    for (const e of events) {
      if (e.type === 'coin') s.coin();
      else if (e.type === 'land') {
        const p = landParams(e.speed);
        if (p) s.play('land', p.gain, p.rate);
      } else if (e.type === 'crumble') {   // a bridge sends one per plank: don't stack the creaks
        const now = this.ctx.currentTime;
        if (now - this.lastCrumble > 0.15) s.play('crumble');
        this.lastCrumble = now;
      } else if (e.type === 'creak') {     // one per timber: the harder the step, the louder and lower
        const now = this.ctx.currentTime;
        if (now - this.lastCreak > 0.07) { s.play('creak', Math.min(1, 0.35 + e.hard * 0.4), 1.25 - Math.min(0.5, e.hard * 0.2) + 0.1 * Math.sin(e.x * 3)); this.lastCreak = now; }
      } else if (['flag', 'trick', 'explode', 'finish', 'boost', 'spring', 'piston', 'lift', 'click', 'hop', 'snap'].includes(e.type)) {
        s.play(e.type, 1, e.type === 'finish' ? semitones(this.music.key) : 1);
        if (e.type === 'finish') this.stingUntil = this.ctx.currentTime + STING;
        if (e.type === 'explode' && e.cause === 'lava') s.play('sizzle');
      }
    }
  }

  // Per frame: engine, scrape loop, the music's layers and mood, and the «lost» jingle.
  // `show`: null while playing, 'menu' (the bot drives behind the menus) or 'paused'.
  update(run, dt, timeScale, scraping, show = null) {
    if (!this.ctx) return;
    const state = show ? 'idle' : run.state, { music } = this;
    this.engine.update(run.car, state === 'playing' && !document.hidden, timeScale);
    this.sfx.setScraping(scraping && state === 'playing');

    const speed = Math.abs(run.car.forwardSpeed);
    this.slowFor = speed < SLOW ? this.slowFor + dt : 0;
    if (show === 'menu' || speed > FAST) music.setLively(true);
    else if (this.slowFor > CALM_AFTER && show !== 'paused') music.setLively(false);
    music.setMood(show === 'paused' ? 'paused' : state === 'exploding' || state === 'lost' || this.ctx.currentTime < this.stingUntil ? 'sting'
      : state === 'playing' && timeScale < 0.8 ? 'slowmo' : 'open');
    if (state === 'lost' && this.prevState !== 'lost') this.sfx.play('lost', 1, semitones(music.key));
    this.prevState = state;
  }
}
