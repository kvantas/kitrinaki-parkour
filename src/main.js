// Entry point: fixed-timestep loop (120 Hz physics, render every frame).

import { Input } from './core/input.js';
import { Run, STEP } from './game/run.js';
import { render } from './render/debug.js';
import { CARS } from './cars/specs.js';
import { TEST_TRACK } from './levels/prototype.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('stage');
const speedEl = document.getElementById('speed');
const lostEl = document.getElementById('lost');
const input = new Input();

let run;
function restart() {
  run = new Run(TEST_TRACK, CARS.kitrinaki);
  lostEl.classList.add('hidden');
}
document.getElementById('retry').addEventListener('click', restart);
restart();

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
    if (code === 'KeyR' || (run.state === 'lost' && (code === 'Enter' || code === 'Space'))) restart();
  }
  run.setInput(input.gas, input.brake);

  let steps = 0;
  while (acc >= STEP && steps < MAX_STEPS) { run.fixedUpdate(STEP); acc -= STEP; steps++; }
  if (steps === MAX_STEPS) acc = 0; // too slow: drop time rather than spiral

  render(ctx, run, acc / STEP);
  speedEl.textContent = `${Math.round(Math.abs(run.car.forwardSpeed) * 3.6)} km/h`;
  lostEl.classList.toggle('hidden', run.state !== 'lost');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handy for debugging from the console.
window.game = { get run() { return run; }, restart };
