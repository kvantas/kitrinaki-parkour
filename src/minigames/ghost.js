// Ghost time trial. While a level is played, the player's inputs are recorded as run-length
// changes [[step, gas, brake], …] (step = fixed physics step, 0/1 flags); the best finished run of
// each level is kept in the save with the car and upgrades it used. Physics is deterministic, so
// a second, independent Run of the same level fed those inputs retraces the run exactly.

import { MiniGame } from './base.js';
import { Run, STEP } from '../game/run.js';
import { LEVELS } from '../levels/index.js';
import { CARS } from '../cars/specs.js';
import { applyUpgrades } from '../cars/upgrades.js';
import { earn } from '../game/progress.js';
import { upgradeLevels } from '../game/shop.js';
import { MAX_GHOSTS } from '../core/save.js';
import { t } from '../core/i18n.js';

const WIN_COINS = 30, PER_SECOND = 10, MAX_SECONDS = 5;

export class Recorder {
  constructor() { this.steps = 0; this.changes = []; this.gas = 0; this.brake = 0; }

  add(gas, brake) {
    const g = +gas, b = +brake;
    if (g !== this.gas || b !== this.brake) this.changes.push([this.steps, g, b]);
    this.gas = g; this.brake = b;
    this.steps++;
  }
}

// Feeds recorded inputs back, one step after the other: at(step) → { gas, brake }.
export class Replay {
  constructor(changes) { this.changes = changes; this.i = 0; this.gas = false; this.brake = false; }

  at(step) {
    while (this.i < this.changes.length && this.changes[this.i][0] <= step) {
      const [, g, b] = this.changes[this.i++];
      this.gas = !!g; this.brake = !!b;
    }
    return this;
  }
}

// Mark of a level's track: a ghost only fits the track it was driven on, so it carries this. It is the
// length (m), plus hundredths for the version of the rope bridges: raise that when they move differently.
const ROPE_VERSION = 3;
const hasRope = level => (level.objects ?? []).some(o => o.type === 'rope');
export function trackMark(level) {
  const length = level.pieces.reduce((s, p) => s + (p.len ?? (p.type === 'loop' ? 4 : 0)), 0);
  return Math.round(length * 10) / 10 + (hasRope(level) ? ROPE_VERSION / 100 : 0);
}

// Removes the ghosts of levels whose track has changed since. Ghosts from before marks were kept
// fit unless the level got a rope bridge (the first change after that).
export function dropStaleGhosts(save, levels = LEVELS) {
  const ghosts = save.minigames.ghosts;
  for (const [id, g] of Object.entries(ghosts)) {
    const level = levels[id];
    if (!level || (g.track === undefined ? hasRope(level) : g.track !== trackMark(level))) delete ghosts[id];
  }
}

// Keeps the run as the level's ghost if it is the first or the fastest. Returns true if kept.
export function offerGhost(save, levelId, recorder, time, carId) {
  const ghosts = save.minigames.ghosts, old = ghosts[levelId];
  if (old && old.time <= time) return false;
  delete ghosts[levelId]; // re-insert last: the oldest ghosts are dropped first
  ghosts[levelId] = { time, car: carId, up: upgradeLevels(save, carId), inputs: recorder.changes, ...(LEVELS[levelId] && { track: trackMark(LEVELS[levelId]) }) };
  for (const id of Object.keys(ghosts).slice(0, Math.max(0, Object.keys(ghosts).length - MAX_GHOSTS))) delete ghosts[id];
  return true;
}

export const ghostSpec = g => applyUpgrades(CARS[g.car] ?? CARS.kitrinaki, g.up);

export class GhostRace extends MiniGame {
  constructor(spec, save, levelId) {
    const g = save.minigames.ghosts[levelId];
    super('ghost', LEVELS[levelId], spec);
    this.levelId = levelId;
    this.best = g;
    this.ghost = new Run(LEVELS[levelId], ghostSpec(g));
    this.replay = new Replay(g.inputs);
    this.recorder = new Recorder();
    this.stepNo = 0;
  }

  step(gas, brake) {
    this.recorder.add(gas, brake);
    super.step(gas, brake);
    const i = this.replay.at(this.stepNo++);
    this.ghost.setInput(i.gas, i.brake);
    this.ghost.fixedUpdate(STEP);
    this.ghost.events.length = 0;
  }

  get done() { return this.run.state === 'lost' || this.run.resultsReady; }

  get hud() {
    const gap = this.ghost.car.chassis.x - this.run.car.chassis.x;
    const info = this.ghost.state === 'finished' ? t('Το φάντασμα τερμάτισε') : gap >= 0 ? t`Φάντασμα μπροστά ${Math.round(gap)} μ` : t`Είσαι μπροστά ${Math.round(-gap)} μ`;
    return { time: this.run.time, info, big: '' };
  }

  finish(save) {
    const run = this.run;
    if (run.state !== 'finished') return { title: t('Έχασες!'), lines: [t('Προσπάθησε ξανά!')], earned: 0, record: false };
    const faster = this.best.time - run.time;
    if (faster <= 0) return { title: t('Σχεδόν!'), lines: [t('Το φάντασμα ήταν πιο γρήγορο.')], earned: 0, record: false };
    const earned = earn(save, WIN_COINS + PER_SECOND * Math.min(MAX_SECONDS, Math.floor(faster)));
    offerGhost(save, this.levelId, this.recorder, run.time, this.spec.id);
    return { title: t('Κέρδισες το φάντασμα!'), lines: [t`${faster.toFixed(1)} δευτ. πιο γρήγορα`], earned, record: true };
  }
}
