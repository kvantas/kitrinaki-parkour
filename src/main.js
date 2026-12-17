// Entry point: fixed-timestep loop (120 Hz physics, render every frame).

import { Input } from './core/input.js';
import { Run, STEP } from './game/run.js';
import { render } from './render/debug.js';
import { CARS } from './cars/specs.js';
import { LEVELS, LEVEL_LIST, nextLevelId } from './levels/index.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('stage');
const $ = id => document.getElementById(id);
const speedEl = $('speed'), timeEl = $('time'), coinsEl = $('coins'), popupsEl = $('popups');
const lostEl = $('lost'), finishedEl = $('finished'), checkpointBtn = $('checkpoint'), nextBtn = $('next');
const input = new Input();

// Until the menus of step 6 exist: ?level=1-2 in the URL, keys 1/2/3.
let levelId = new URLSearchParams(location.search).get('level');
if (!LEVELS[levelId]) levelId = LEVEL_LIST[0].id;

let run, resultsShown = false;
function start(opts) {
  run = new Run(LEVELS[levelId], CARS.kitrinaki, opts);
  resultsShown = false;
  lostEl.classList.add('hidden');
  finishedEl.classList.add('hidden');
  popupsEl.replaceChildren();
}
const restart = () => start();
const fromFlag = () => run.checkpoint && start(run.checkpoint);
const nextLevel = () => {
  const next = nextLevelId(levelId);
  if (next) { levelId = next; history.replaceState(null, '', `?level=${levelId}`); }
  restart();
};
function loadLevel(id) {
  if (!LEVELS[id]) return;
  levelId = id;
  history.replaceState(null, '', `?level=${id}`);
  restart();
}
$('retry').addEventListener('click', restart);
checkpointBtn.addEventListener('click', fromFlag);
$('again').addEventListener('click', restart);
nextBtn.addEventListener('click', nextLevel);
restart();

const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

function showResults() {
  const r = run.result;
  $('stars').innerHTML = [0, 1, 2].map(i => `<span class="${i < r.stars ? '' : 'off'}">★</span>`).join('');
  $('results').innerHTML =
    `Χρόνος: ${fmt(r.time)} (στόχος ${fmt(r.targetTime)})<br>` +
    `Νομίσματα: ${r.collected}/${r.total}<br>Μπόνους: +${r.bonus}`;
  nextBtn.disabled = !nextLevelId(levelId);
  finishedEl.classList.remove('hidden');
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

const MAX_STEPS = 6;
let acc = 0, last = performance.now();

function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;

  for (const code of input.pressed()) {
    if (code === 'KeyR') restart();
    else if (run.state === 'lost' && (code === 'Enter' || code === 'Space')) restart();
    else if (run.state === 'lost' && code === 'KeyC') fromFlag();
    else if (run.resultsReady && (code === 'KeyN' || code === 'Enter')) nextLevel();
    else if (/^Digit[1-9]$/.test(code)) loadLevel(`1-${code.slice(5)}`);
  }
  run.setInput(input.gas, input.brake);

  let steps = 0;
  while (acc >= STEP && steps < MAX_STEPS) { run.fixedUpdate(STEP); acc -= STEP; steps++; }
  if (steps === MAX_STEPS) acc = 0; // too slow: drop time rather than spiral

  render(ctx, run, acc / STEP);
  speedEl.textContent = `${Math.round(Math.abs(run.car.forwardSpeed) * 3.6)} km/h`;
  timeEl.textContent = fmt(run.time);
  coinsEl.textContent = `● ${run.coinsCollected}/${run.coins.length}` + (run.bonus ? ` +${run.bonus}` : '');
  for (const p of run.popups) {
    if (p.shown) continue;
    p.shown = true;
    const el = document.createElement('div');
    el.textContent = `${p.text} +${p.coins}`;
    popupsEl.append(el);
    setTimeout(() => el.remove(), 2200);
  }
  lostEl.classList.toggle('hidden', run.state !== 'lost');
  checkpointBtn.classList.toggle('hidden', !run.checkpoint);
  if (run.resultsReady && !resultsShown) { resultsShown = true; showResults(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handy for debugging from the console.
window.game = { get run() { return run; }, restart, loadLevel };
