// Entry point: fixed-timestep loop (120 Hz physics, render every frame) and the screen flow.
//   title → worlds → levels → play ⇄ paused / lost / results; settings from title or pause.
// Behind the menus the canvas shows an attract mode: the bot driving level 1-1.

import { Input } from './core/input.js';
import * as store from './core/save.js';
import { Run, STEP } from './game/run.js';
import { botInput } from './game/bot.js';
import { recordResult, isUnlocked, worldOf } from './game/progress.js';
import { render } from './render/renderer.js';
import { Fx } from './render/fx.js';
import { groundAt } from './game/terrain.js';
import { CARS, CAR_LIST } from './cars/specs.js';
import { carSpecFor, upgradeLevels } from './game/shop.js';
import { MINIGAME } from './minigames/index.js';
import { dateSeed } from './minigames/daily.js';
import { claimLogin, checkAchievements } from './game/meta.js';
import { Recorder, offerGhost } from './minigames/ghost.js';
import { GameAudio } from './audio/audio.js';
import { LEVELS, nextLevelId } from './levels/index.js';
import { Menus, fmt } from './ui/menus.js';
import * as garage from './ui/garage.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('stage');
const $ = id => document.getElementById(id);
const bigEl = $('big'), speedEl = $('speed'), timeEl = $('time'), coinsEl = $('coins'), popupsEl = $('popups'), toastsEl = $('toasts'), soundEl = $('sound');
const input = new Input();
const fx = new Fx();

// Save: loaded once, written at meaningful moments.
const save = store.load();
const persist = () => store.save(save);
const audio = new GameAudio(save.settings, persist);
const menus = new Menus($('menu'), save, act);

const showSound = () => { soundEl.textContent = save.settings.muted ? '🔇 Ήχος: όχι' : '🔈 Ήχος: ναι'; };
audio.onChange = () => { showSound(); if (mode === 'settings') menus.refresh(); };
showSound();
stage.addEventListener('mousedown', e => e.target.closest('button') && e.preventDefault()); // keep keyboard focus off buttons
soundEl.addEventListener('click', () => audio.toggleMute());
$('pause').addEventListener('click', pause);
document.addEventListener('click', e => e.target.closest('button') && audio.click());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return mode === 'title' && toTitle(); // a new day may have started
  persist();
  pause();
});

let mode, settingsFrom, settingsData, garageFrom, run, runInfo, levelId, attract = false, timeScale = 1;
let mini = null, miniStart = null;  // the running mini-game, and { id, arg } to restart it
let recorder = null, carUsed;        // inputs of the level run being played (for its ghost)

function setMode(m, data) {
  mode = m;
  stage.dataset.mode = m;
  if (m === 'play') menus.hide(); else menus.show(m, data);
}

// Bot driving 1-1 behind the menus; its sound effects are not played.
function startAttract() {
  endRun();
  mini = null;
  bigEl.textContent = '';
  run = new Run(LEVELS['1-1'], carSpecFor(save));
  attract = true;
  audio.playMusic(1);
  fx.reset();
  timeScale = 1;
  popupsEl.replaceChildren();
}

function startLevel(id, opts, carId) {
  endRun();
  mini = null;
  levelId = id;
  carUsed = carId ?? save.cars.selected;
  run = new Run(LEVELS[id], carSpecFor(save, carUsed), opts);
  recorder = opts ? null : new Recorder(); // a ghost needs a run from the start
  attract = false;
  runInfo = { startX: run.car.chassis.x };
  save.stats.runs++;
  audio.playMusic(worldOf(id));
  fx.reset();
  timeScale = 1;
  popupsEl.replaceChildren();
  setMode('play');
}

function startMini(id, arg = miniStart?.arg) {
  endRun();
  miniStart = { id, arg };
  mini = MINIGAME[id].create(save, arg);
  run = mini.run;
  attract = false;
  recorder = null;
  runInfo = { startX: run.car.chassis.x };
  save.stats.runs++;
  audio.playMusic(run.trackDef.world ?? 1);
  fx.reset();
  timeScale = 1;
  popupsEl.replaceChildren();
  setMode('play');
}

// Adds the metres driven in the current run to the stats (once per run).
function endRun() {
  if (!runInfo) return;
  save.stats.distance += Math.max(0, run.car.chassis.x - runInfo.startX);
  runInfo = null;
}

// Pays what the run or purchase just unlocked and shows a toast for each. Call before persist().
function awards() {
  for (const a of checkAchievements(save)) {
    const el = document.createElement('div');
    el.textContent = `🏆 ${a.name} +● ${a.reward}`;
    toastsEl.append(el);
    setTimeout(() => el.remove(), 3000);
  }
}

// The title screen, preceded by the daily gift when today's is not claimed yet.
function toTitle() {
  const gift = claimLogin(save, dateSeed());
  if (gift) { awards(); persist(); }
  if (!attract) startAttract();
  setMode(gift ? 'login' : 'title', gift ?? undefined);
}

function enterMenu(m, data) {
  if (!attract) startAttract();
  setMode(m, data);
}

function pause() {
  if (mode === 'play') setMode('paused', { mini: !!mini });
}

function finishRun() {
  endRun();
  const r = run.result;
  const rec = recordResult(save, levelId, r);
  if (r.finished && recorder) offerGhost(save, levelId, recorder, r.time, carUsed);
  awards();
  persist();
  if (!r.finished) return setMode('lost', { hasCheckpoint: !!run.checkpoint });
  const next = nextLevelId(levelId);
  setMode('results', { r, rec, total: save.coins, hasNext: !!next && isUnlocked(save, next) });
}

function finishMini() {
  const daily = save.minigames.daily.lastDone;
  const res = mini.finish(save);
  save.stats.minis++;
  if (save.minigames.daily.lastDone !== daily) save.stats.dailies++;
  awards();
  persist();
  setMode('miniresults', { res, total: save.coins });
}

// One physics step of whatever is being played.
function advance() {
  if (mini) {
    mini.step(input.gas, input.brake);
    run = mini.run; // the stunt park hands out a new run after an explosion
    return;
  }
  if (run.state === 'playing') recorder?.add(input.gas, input.brake);
  run.fixedUpdate(STEP);
}

function act(name, arg) {
  switch (name) {
    case 'title': return toTitle();
    case 'loginDone': return enterMenu('title');
    case 'worlds': case 'trophies': return enterMenu(name);
    case 'world': return enterMenu('levels', { world: Number(arg) });
    case 'levels': return enterMenu('levels', { world: worldOf(levelId) });
    case 'level': return startLevel(arg);
    case 'again': return startLevel(levelId);
    case 'next': return startLevel(nextLevelId(levelId));
    case 'checkpoint': return startLevel(levelId, run.checkpoint);
    case 'resume': return setMode('play');
    case 'garage': garageFrom = { mode, data: menus.data }; return setMode('garage', { car: Math.max(0, CAR_LIST.findIndex(c => c.id === save.cars.selected)) });
    case 'closeGarage': return enterMenu(garageFrom.mode, garageFrom.data);
    case 'carPrev': case 'carNext': case 'carBuy': case 'carPick': case 'upgrade': {
      menus.refresh(garage.act(save, name, arg, menus.data));
      awards();
      persist();
      return name === 'carPick' ? startAttract() : undefined;
    }
    case 'minis': return enterMenu('minis');
    case 'mini': return arg === 'ghost' ? enterMenu('ghosts') : startMini(arg);
    case 'ghostRace': return startMini('ghost', arg);
    case 'miniAgain': return startMini(miniStart.id);
    case 'settings': settingsFrom = mode; settingsData = menus.data; return setMode('settings');
    case 'closeSettings': return setMode(settingsFrom, settingsData);
    case 'mute': return audio.toggleMute();
    case 'vol': {
      const [key, dir] = arg.split(':');
      const v = Math.round((save.settings[key] + Number(dir) * 0.1) * 10) / 10;
      return audio.set({ [key]: Math.min(1, Math.max(0, v)) });
    }
    case 'wipeAsk': return menus.refresh({ confirm: true }, 'wipeNo');
    case 'wipeNo': return menus.refresh({ confirm: false });
    case 'wipe':
      store.resetSave(save);
      persist();
      audio.apply();
      menus.refresh({ confirm: false });
      return showSound();
  }
}

function resize() {
  const fit = Math.min(innerWidth / canvas.width, innerHeight / canvas.height);
  const scale = fit >= 1 ? Math.floor(fit) : fit; // integer scaling keeps pixels crisp
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
  stage.style.fontSize = `${Math.max(10, scale * 6)}px`;
}
addEventListener('resize', resize);
resize();

// Slow motion while falling from a big jump (set enabled to false to turn it off).
const SLOWMO = { enabled: true, scale: 0.55, minHeight: 4, easeIn: 6, easeOut: 20 }; // heights in m, ease rates per s

function slowMoTarget() {
  if (!SLOWMO.enabled || attract || run.state !== 'playing') return 1;
  const c = run.car.chassis;
  const high = c.y - groundAt(run.terrain, c.x).y > SLOWMO.minHeight; // also true over a pit
  return run.car.airborne && c.vy < 0 && high ? SLOWMO.scale : 1;
}

function handleKeys() {
  for (const code of input.pressed()) {
    if (code === 'F3') fx.debug = !fx.debug;
    else if (code === 'KeyM') audio.toggleMute();
    else if (menus.key(code)) continue;
    else if (mode === 'play' && (code === 'Escape' || code === 'KeyP')) pause();
    else if (code === 'KeyR' && !attract && mode === 'play') mini ? startMini(miniStart.id) : startLevel(levelId);
  }
}

// Stats from this frame's events (before they are drained).
function countEvents() {
  const st = save.stats;
  for (const e of run.events) {
    if (e.type !== 'trick') continue;
    if (e.kind === 'flip') {
      st.flips++;
      if (e.n < 0) st.frontFlips++;
      st.bestFlip = Math.max(st.bestFlip, Math.abs(e.n));
    } else if (e.kind === 'perfect') st.perfects++;
  }
}

const MAX_STEPS = 6;
let acc = 0, last = performance.now();

function frame(now) {
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleKeys();

  // Paused (also while settings were opened from the pause menu): nothing advances.
  const frozen = mode === 'paused' || (mode === 'settings' && settingsFrom === 'paused') || (mini && mode !== 'play');
  if (!frozen) {
    const target = slowMoTarget();
    timeScale += (target - timeScale) * (1 - Math.exp(-(target < timeScale ? SLOWMO.easeIn : SLOWMO.easeOut) * realDt));
    acc += realDt * timeScale;
    if (attract) {
      const i = botInput(run);
      run.setInput(i.gas, i.brake);
      if (run.state === 'lost' || run.endTimer > 1.5) startAttract();
    } else if (!mini) {
      run.setInput(input.gas, input.brake);
    }
    let steps = 0;
    while (acc >= STEP && steps < MAX_STEPS) { attract ? run.fixedUpdate(STEP) : advance(); acc -= STEP; steps++; }
    if (steps === MAX_STEPS) acc = 0; // too slow: drop time rather than spiral
    if (!attract) { audio.handle(run.events); countEvents(); }
    fx.handle(run.events, run);
    run.events.length = 0;
    fx.update(realDt * timeScale, run);
  }
  audio.update(attract || frozen ? { car: run.car, state: 'idle' } : run, timeScale, fx.scraping);
  render(ctx, run, acc / STEP, fx, mini);

  if (!attract) {
    speedEl.textContent = `${Math.round(Math.abs(run.car.forwardSpeed) * 3.6)} km/h`;
    const hud = mini?.hud;
    timeEl.textContent = fmt(hud ? hud.time ?? 0 : run.time);
    timeEl.style.visibility = hud && hud.time === null ? 'hidden' : '';
    coinsEl.textContent = hud ? hud.info : `● ${run.coinsCollected}/${run.coins.length}` + (run.bonus ? ` +${run.bonus}` : '');
    bigEl.textContent = hud?.big ?? '';
    for (const p of mini ? mini.popups : run.popups) {
      if (p.shown) continue;
      p.shown = true;
      const el = document.createElement('div');
      el.textContent = `${p.text} +${p.coins}`;
      popupsEl.append(el);
      setTimeout(() => el.remove(), 2200);
    }
    if (mode === 'play' && (mini ? mini.done : run.state === 'lost' || run.resultsReady)) mini ? finishMini() : finishRun();
  }
  requestAnimationFrame(frame);
}

// ?level=1-2 is a developer shortcut: start that level directly, ignoring locks.
const params = new URLSearchParams(location.search), wanted = params.get('level');
if (LEVELS[wanted]) startLevel(wanted, undefined, CARS[params.get('car')]?.id); else { startAttract(); toTitle(); } // &car=mini tries any car
requestAnimationFrame(frame);

// Handy for debugging from the console.
window.game = { get run() { return run; }, get mini() { return mini; }, save, audio, loadLevel: id => LEVELS[id] && startLevel(id), startMini };
