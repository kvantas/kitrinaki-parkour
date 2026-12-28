// Entry point: fixed-timestep loop (120 Hz physics, render every frame) and the screen flow.
//   title → worlds → levels → play ⇄ paused / lost / results; settings from title or pause.
// Behind the menus the canvas shows an attract mode: the bot driving level 1-1.

import { Input } from './core/input.js';
import { t, language, otherLanguage, setLanguage } from './core/i18n.js';
import * as store from './core/save.js';
import { Run, STEP } from './game/run.js';
import { botInput } from './game/bot.js';
import { recordResult, isUnlocked, worldOf } from './game/progress.js';
import { render } from './render/renderer.js';
import { Fx } from './render/fx.js';
import { Hud } from './render/hud.js';
import { BASE_W, MAX_W } from './render/pixels.js';
import { withIcons } from './render/icons.js';
import { groundAt } from './game/terrain.js';
import { CARS, CAR_LIST } from './cars/specs.js';
import { carSpecFor, upgradeLevels } from './game/shop.js';
import { MINIGAME } from './minigames/index.js';
import { dateSeed } from './minigames/daily.js';
import { claimLogin, checkAchievements } from './game/meta.js';
import { Recorder, dropStaleGhosts, offerGhost } from './minigames/ghost.js';
import { GameAudio } from './audio/audio.js';
import { LEVELS, nextLevelId } from './levels/index.js';
import { Menus, fmt } from './ui/menus.js';
import * as garage from './ui/garage.js';
import * as fullscreen from './ui/fullscreen.js';
import { fitScale, needsRotate, viewWidth } from './ui/layout.js';
import { setupPedals, detectTouch } from './ui/touch.js';
import { Tutorial, hintText, wantsTutorial } from './game/tutorial.js';
import { gateTip, gateAdvice, landingAdvice, lossCause, contraptionTip } from './game/needs.js';
import { spin } from './game/wheel.js';
import { checkMissions } from './game/missions.js';
import { enterCode } from './game/codes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('stage');
const $ = id => document.getElementById(id);
const toastsEl = $('toasts'), soundEl = $('sound'), fsEl = $('fs'), helpEl = $('help'), tipEl = $('tip');
const input = new Input();
const fx = new Fx(), hud = new Hud();

// Save: loaded once, written at meaningful moments.
const save = store.load();
dropStaleGhosts(save);
const persist = () => store.save(save);
const audio = new GameAudio(save.settings, persist);
const menus = new Menus($('menu'), save, act);

const showSound = () => { soundEl.innerHTML = withIcons(t(save.settings.muted ? '🔇 Ήχος: όχι' : '🔈 Ήχος: ναι')); };
audio.onChange = () => { showSound(); if (mode === 'settings') menus.refresh(); };
showSound();
// Writes only when the text changed (DOM writes every frame are wasteful).
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

// Touch: pedals, touch wording in the help line, no browser gestures or menus inside the game.
let touch = false;
const HELP = ['→/D γκάζι · ←/A φρένο · Esc παύση · M ήχος', 'Δεξί πεντάλ γκάζι · Αριστερό φρένο'];
function setTouch() {
  touch = true;
  stage.classList.add('touch');
  document.body.classList.add('touch');
  helpEl.textContent = t(HELP[1]);
  resize();
}
const releasePedals = setupPedals({ gas: $('pedalGas'), brake: $('pedalBrake') }, input.touch);
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

// Fullscreen button (hidden where the API is missing) and the F key.
const showFs = () => { fsEl.innerHTML = withIcons(t(fullscreen.active() ? '⛶ Πλήρης οθόνη: ναι' : '⛶ Πλήρης οθόνη: όχι')); };
if (fullscreen.supported()) { fsEl.classList.remove('hidden'); showFs(); }
fsEl.addEventListener('click', fullscreen.toggle);

// Everything outside the menus that carries text, in the language of the settings.
function applyLanguage() {
  setLanguage(save.settings.lang);
  document.documentElement.lang = language();
  document.title = `${t('Κιτρινάκι')} Parkour`;
  helpEl.textContent = t(HELP[touch ? 1 : 0]);
  document.querySelector('#rotate p').textContent = t('Γύρισε τη συσκευή οριζόντια');
  document.querySelector('#rotate small').textContent = fullscreen.needsHomeScreen() ? t(fullscreen.HOME_SCREEN_TIP) : '';
  $('pause').setAttribute('aria-label', t('Παύση'));
  showSound();
  showFs();
}
applyLanguage();
fullscreen.onChange(() => { showFs(); if (mode === 'settings') menus.refresh(); resize(); });

stage.addEventListener('mousedown', e => e.target.closest('button') && e.preventDefault()); // keep keyboard focus off buttons
soundEl.addEventListener('click', () => audio.toggleMute());
$('pause').addEventListener('click', pause);
$('pause').innerHTML = withIcons('⏸');
document.addEventListener('click', e => e.target.closest('button') && audio.click());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return mode === 'title' && toTitle(); // a new day may have started
  persist();
  pause();
});

let mode, settingsFrom, settingsData, garageFrom, run, runInfo, levelId, attract = false, timeScale = 1;
let tutorial = null;                 // first-level hints (1-1 until finished once)
let stuckTime = 0;                   // s the car has been stopped while the player pushes a pedal (hop hint)
let flag = null;                     // where the last level run can go on from: its last flag (Run.checkpoint)
let gateFail = null;                 // { need, level } of the upgrade gate the car failed at in this run
let mini = null, miniStart = null;  // the running mini-game, and { id, arg } to restart it
let recorder = null, carUsed;        // inputs of the level run being played (for its ghost)

function setMode(m, data) {
  mode = m;
  stage.dataset.mode = m;
  if (m !== 'play') releasePedals();
  if (m === 'play') menus.hide(); else menus.show(m, data);
}

// Bot driving 1-1 behind the menus; its sound effects are not played.
function startAttract() {
  endRun();
  mini = null;
  run = new Run(LEVELS['1-1'], carSpecFor(save));
  attract = true;
  tutorial = null;
  audio.playMusic('menu');
  fx.reset();
  timeScale = 1;
  hud.reset();
}

function startLevel(id, opts, carId) {
  endRun();
  mini = null;
  levelId = id;
  carUsed = carId ?? save.cars.selected;
  run = new Run(LEVELS[id], carSpecFor(save, carUsed), opts);
  recorder = opts ? null : new Recorder(); // a ghost needs a run from the start
  attract = false;
  tutorial = !opts && wantsTutorial(id, save) ? new Tutorial() : null;
  gateFail = null;
  runInfo = { startX: run.car.chassis.x };
  save.stats.runs++;
  audio.playMusic(worldOf(id));
  fx.reset();
  timeScale = 1;
  hud.reset();
  setMode('play');
}

// Goes on from the last flag of the level, or from its start if none was reached. Behind a menu the run
// on the screen may already be the bot's, so then the flag kept by finishRun counts.
const fromFlag = () => startLevel(levelId, (attract ? flag : run.checkpoint) ?? undefined);

function startMini(id, arg = miniStart?.arg) {
  endRun();
  miniStart = { id, arg };
  mini = MINIGAME[id].create(save, arg);
  run = mini.run;
  attract = false;
  recorder = null;
  tutorial = null;
  runInfo = { startX: run.car.chassis.x };
  save.stats.runs++;
  audio.playMusic('mini');
  fx.reset();
  timeScale = 1;
  hud.reset();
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
  const toast = html => {
    const el = document.createElement('div');
    el.innerHTML = withIcons(html);
    toastsEl.append(el);
    setTimeout(() => el.remove(), 3000);
  };
  for (const a of checkAchievements(save)) toast(`🏆 ${t(a.name)} +● ${a.reward}`);
  for (const m of checkMissions(save)) toast(`✔ ${m.text} +● ${m.reward} +1 🎡`);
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
  if (mode === 'play') setMode('paused', { mini: !!mini, hasFlag: !mini && !!run.checkpoint });
}

function finishRun() {
  endRun();
  const r = run.result;
  const rec = recordResult(save, levelId, r);
  if (r.finished && recorder) offerGhost(save, levelId, recorder, r.time, carUsed);
  awards();
  persist();
  flag = run.checkpoint;
  if (!r.finished) return setMode('lost', { hasFlag: !!flag, advice: gateAdvice(gateFail, save, carUsed) ?? landingAdvice(lossCause(run)) });
  const next = nextLevelId(levelId);
  setMode('results', { r, rec, total: save.coins, hasNext: !!next && isUnlocked(save, next), nextId: next });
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
    case 'worlds': case 'trophies': case 'wheel': return enterMenu(name);
    case 'spin': {   // paid and saved at once; the wheel only shows it
      const res = spin(save, dateSeed(), Math.random);
      if (!res) return;
      persist();
      return menus.refresh({ spin: res, won: 0 });
    }
    case 'tick': return audio.click();
    case 'spinDone': {
      const { spin: res } = menus.data;
      audio.fanfare();
      menus.refresh({ spin: null, rest: res.index, won: res.coins }, 'spin');
      awards();
      return persist();
    }
    case 'codes': return enterMenu('codes', { code: '' });
    case 'digit': {
      const code = (menus.data.code + arg).slice(0, 4);
      return menus.refresh({ code, msg: '' }, code.length === 4 && 'codeOk'); // Enter now confirms
    }
    case 'codeDel': return menus.refresh({ code: menus.data.code.slice(0, -1), msg: '' });
    case 'codeOk': {
      const res = enterCode(save, menus.data.code);
      if (res.ok) persist();
      const msg = !res.ok ? t('Λάθος κωδικός. Δοκίμασε ξανά!')
        : res.cheat === 'all' ? t('Κόλπο! Άνοιξαν όλες οι πίστες και όλα τα αμάξια, με όλες τις αναβαθμίσεις στο τέρμα!')
        : res.cheat ? t('Κόλπο! Άνοιξαν όλες οι πίστες. Τα αμάξια μένουν όπως είναι.')
        : res.opened ? t`Άνοιξαν οι πίστες μέχρι την ${res.levelId}!` : t`Η πίστα ${res.levelId} ήταν ήδη ανοιχτή.`;
      return menus.refresh({ code: '', msg, ok: res.ok }, 'digit');
    }
    case 'world': return enterMenu('levels', { world: Number(arg) });
    case 'levels': return enterMenu('levels', { world: worldOf(levelId) });
    case 'level': return startLevel(arg);
    case 'again': return startLevel(levelId);
    case 'next': return startLevel(nextLevelId(levelId));
    case 'checkpoint': return fromFlag();
    case 'resume': return setMode('play');
    case 'garage': garageFrom = { mode, data: menus.data }; return setMode('garage', { car: Math.max(0, CAR_LIST.findIndex(c => c.id === save.cars.selected)) });
    case 'closeGarage': return enterMenu(garageFrom.mode, garageFrom.data);
    case 'lang':
      save.settings.lang = otherLanguage();
      persist();
      applyLanguage();
      return menus.refresh();
    case 'carPrev': case 'carNext': case 'carBuy': case 'upgrade': {
      const before = save.cars.selected;
      menus.refresh(garage.act(save, name, arg, menus.data));
      awards();
      persist();
      return attract && save.cars.selected !== before ? startAttract() : undefined;   // the new car drives behind the menu
    }
    case 'minis': return enterMenu('minis');
    case 'mini': return arg === 'ghost' ? enterMenu('ghosts') : startMini(arg);
    case 'ghostRace': return startMini('ghost', arg);
    case 'miniAgain': return startMini(miniStart.id);
    case 'settings': settingsFrom = mode; settingsData = menus.data; return setMode('settings');
    case 'closeSettings': return setMode(settingsFrom, settingsData);
    case 'mute': return audio.toggleMute();
    case 'fullscreen': return fullscreen.toggle();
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

// Scale the canvas to the visible viewport and the UI font with it. The picture goes under a phone's notch;
// #ui and the in-game display stay inside the safe area.
let hudInset = [0, 0];
function resize() {
  const vv = window.visualViewport, safe = getComputedStyle($('ui'));
  const pad = side => parseFloat(safe[side]) || 0;
  const w = vv?.width ?? innerWidth;
  const h = vv?.height ?? innerHeight;
  const scale = fitScale(w, h, BASE_W, canvas.height), width = viewWidth(w, scale, BASE_W, MAX_W);
  if (canvas.width !== width) canvas.width = width;   // setting it clears the picture
  hudInset = [pad('left'), pad('right')].map(px => Math.ceil(px / scale));
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
  stage.style.fontSize = `${scale * 6}px`;
  document.body.style.height = vv ? `${vv.height}px` : '';
  if (touch) menus.fit({ w: w - pad('left') - pad('right'), h: h - pad('top') - pad('bottom') });
  checkOrientation();
}

// Portrait on a touch device: the rotate overlay covers the game, which pauses meanwhile.
function checkOrientation() {
  const portrait = needsRotate(touch, innerWidth, innerHeight);
  document.body.classList.toggle('portrait', portrait);
  if (portrait) { input.touch.gas = input.touch.brake = false; pause(); }
}
for (const t of [window, window.visualViewport]) t?.addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 100)); // sizes settle after the event
resize();
detectTouch(setTouch);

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
    else if (code === 'KeyF') fullscreen.toggle();
    else if (code === 'KeyM') audio.toggleMute();
    else if (menus.key(code)) continue;
    else if (mode === 'play' && (code === 'Escape' || code === 'KeyP')) pause();
    else if (code === 'KeyR' && !attract && mode === 'play') mini ? startMini(miniStart.id) : fromFlag();
  }
}

// Stats from this frame's events (before they are drained).
function countEvents() {
  const st = save.stats;
  for (const e of run.events) {
    if (e.type === 'gateFail') gateFail ??= e;
    if (e.type !== 'trick') continue;
    if (e.kind === 'flip') {
      st.flips++;
      if (e.n < 0) st.frontFlips++;
      st.bestFlip = Math.max(st.bestFlip, Math.abs(e.n));
    } else if (e.kind === 'perfect') st.perfects++;
  }
}

function tutorialState() {
  const car = run.car;
  return { time: run.time, x: car.chassis.x, speed: Math.abs(car.forwardSpeed), airborne: car.airborne, airTime: run.airTime, tilt: car.chassis.cos, coins: run.coinsCollected };
}

// What the in-game display shows (mini-games replace parts of it).
const HUD_MODES = new Set(['play', 'paused', 'lost', 'results', 'miniresults']);
function hudData() {
  const { car } = run, m = mini?.hud, speed = Math.abs(car.forwardSpeed), { engine, wheels } = car.spec;
  const time = m ? m.time : run.time;
  return {
    time: time === null ? null : fmt(time), coins: run.coinsCollected, total: run.coins.length, bonus: run.bonus, info: m?.info, big: m?.big,
    kmh: Math.round(speed * 3.6), speedShare: Math.min(1, speed / (engine.maxWheelSpeed * wheels[0].radius)),
  };
}

const MAX_STEPS = 6;
let acc = 0, last = performance.now();

function frame(now) {
  const realDt = Math.max(0, Math.min(0.1, (now - last) / 1000)); // the first rAF time can precede `last`
  last = now;
  if (realDt > 0) fx.fps += (1 / realDt - fx.fps) * 0.1;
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
  audio.update(run, realDt, timeScale, fx.scraping, attract ? 'menu' : frozen ? 'paused' : null);
  render(ctx, run, acc / STEP, fx, mini);

  if (!attract) {
    const hint = tutorial && mode === 'play' && run.state === 'playing' ? tutorial.update(tutorialState()) : null;
    const live = !hint && !mini && mode === 'play' && run.state === 'playing';
    stuckTime = live && (input.gas || input.brake) && Math.abs(run.car.forwardSpeed) < 0.5 ? stuckTime + realDt : 0;
    const stuck = stuckTime > 1.5 ? t(touch ? 'Κόλλησες; Πάτα και τα δύο πεντάλ μαζί για να πηδήξεις!' : 'Κόλλησες; Πάτα γκάζι και φρένο (→ και ←) μαζί για να πηδήξεις!') : '';
    const gate = live ? stuck || gateTip(run, save, carUsed) || (save.levels[levelId]?.stars ? '' : contraptionTip(run)) : '';
    setText(tipEl, hint ? hintText(hint, touch) : gate);
    for (const p of mini ? mini.popups : run.popups) {
      if (!p.shown) hud.popup(p.text, p.coins);
      p.shown = true;
    }
    if (HUD_MODES.has(mode)) hud.draw(ctx, run, hudData(), frozen ? 0 : realDt, hudInset);
    if (mode === 'play' && (mini ? mini.done : run.state === 'lost' || run.resultsReady)) mini ? finishMini() : finishRun();
  }
  requestAnimationFrame(frame);
}

// ?level=1-2 is a developer shortcut: start that level directly, ignoring locks.
const params = new URLSearchParams(location.search), wanted = params.get('level');
const startX = Number(params.get('x')) || undefined; // &car=mini tries any car, &x=420 starts at track x
if (LEVELS[wanted]) startLevel(wanted, startX && { startX }, CARS[params.get('car')]?.id); else { startAttract(); toTitle(); }
requestAnimationFrame(frame);

// Handy for debugging from the console.
// game.bench(n) times n rendered frames of the current run and n physics steps of a throwaway 1-1 run.
function bench(n = 300) {
  const t0 = performance.now();
  for (let i = 0; i < n; i++) render(ctx, run, (i % 10) / 10, fx, mini);
  ctx.getImageData(0, 0, 1, 1); // forces the GPU to finish before the clock stops
  const renderMs = (performance.now() - t0) / n;
  const r = new Run(LEVELS['1-1'], carSpecFor(save)), t1 = performance.now();
  for (let i = 0; i < n; i++) { const b = botInput(r); r.setInput(b.gas, b.brake); r.fixedUpdate(STEP); if (r.state === 'lost') break; }
  const stepMs = (performance.now() - t1) / n;
  // 120 Hz physics = 2 steps per 60 FPS frame.
  return { renderMs, stepMs, frameMs: renderMs + 2 * stepMs, budgetMs: 1000 / 60 };
}

window.game = { get run() { return run; }, get mini() { return mini; }, save, audio, loadLevel: id => LEVELS[id] && startLevel(id), startMini, bench };
