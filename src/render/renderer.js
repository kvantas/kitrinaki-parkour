// Draws one frame: sky, parallax, terrain, level objects, collectibles, car, effects.
// Reads the Run only; bodies are interpolated between the last two physics steps.

import { groundAt } from '../game/terrain.js';
import { paletteFor } from './palettes.js';
import { sceneFor, drawParallax } from './parallax.js';
import { drawGround, drawLoops } from './ground.js';
import { drawObjects, interpolated } from './objects.js';
import { getSprites, wheelFrame } from './sprites.js';
import { drawDebug } from './debugOverlay.js';
import { drawMiniWorld } from './minigames.js';

export const PX_PER_M = 16;
const GHOST_ALPHA = 0.45;

// Pixel mapping for one frame; the shake offset is folded into the camera pixel.
function makeView(ctx, cam, shake) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const camPxX = Math.round(cam.x * PX_PER_M) - shake.x, camPxY = Math.round(cam.y * PX_PER_M) + shake.y;
  return {
    W, H, camPxX, camPxY,
    sx: x => Math.round(x * PX_PER_M) - camPxX + W / 2,
    sy: y => Math.round(H / 2 - y * PX_PER_M + camPxY),
  };
}

// `mini` (optional): the running mini-game, which may add scenery and a ghost car.
export function render(ctx, run, alpha, fx, mini = null) {
  const pal = paletteFor(run.trackDef);
  const sprites = getSprites(run.car.spec);
  const view = makeView(ctx, run.camera, fx.shake.offset());
  ctx.imageSmoothingEnabled = false;

  drawParallax(ctx, sceneFor(pal), run.camera.x, run.camera.y, run.trackDef.start.y + 1.5, fx.t);
  drawGround(ctx, run, pal, view, fx.t);
  drawLoops(ctx, run, pal, view);
  drawObjects(ctx, run, view, alpha, fx.t);
  drawFlags(ctx, run, sprites, view, fx.t);
  drawCoins(ctx, run, sprites, view, fx.t);
  if (mini) drawMiniWorld(ctx, mini, view, fx.t);
  fx.draw(ctx, view, 0);
  if (mini?.ghost) {
    ctx.globalAlpha = GHOST_ALPHA;
    drawCar(ctx, mini.ghost, getSprites(mini.ghost.car.spec), view, alpha);
    ctx.globalAlpha = 1;
  }
  drawCar(ctx, run, sprites, view, alpha);
  fx.draw(ctx, view, 1);

  if (fx.flash > 0) {
    ctx.globalAlpha = Math.ceil(fx.flash * 4) / 5;
    ctx.fillStyle = '#fff8e0';
    ctx.fillRect(0, 0, view.W, view.H);
    ctx.globalAlpha = 1;
  }
  if (fx.debug) drawDebug(ctx, run, view, alpha, fx.fps);
}

function drawCar(ctx, run, sprites, view, alpha) {
  const car = run.car;
  if (car.state === 'driving') {
    const c = interpolated(car.chassis, alpha);
    ctx.save();
    ctx.translate(view.sx(c.x), view.sy(c.y));
    ctx.rotate(-c.angle);
    ctx.drawImage(sprites.car, -sprites.carOrigin.x, -sprites.carOrigin.y);
    ctx.restore();
  }
  for (const w of car.wheels) {
    const p = interpolated(w.body, alpha);
    const frame = wheelFrame(sprites, p.angle);
    ctx.drawImage(frame, view.sx(p.x) - frame.width / 2, view.sy(p.y) - frame.height / 2);
  }
}

function drawCoins(ctx, run, sprites, view, t) {
  const { W } = view, coins = run.coins;
  for (let i = 0; i < coins.length; i++) {
    const c = coins[i];
    if (c.got) continue;
    const x = view.sx(c.x);
    if (x < -8 || x > W + 8) continue;
    const frame = sprites.coin[Math.floor(t * 9 + i * 0.7) % sprites.coin.length];
    ctx.drawImage(frame, x - 6, view.sy(c.y) - 6 + Math.round(Math.sin(t * 3 + c.x)));
  }
}

function drawPole(ctx, x, yTop, yBottom) {
  ctx.fillStyle = '#2a2630'; ctx.fillRect(x - 1, yTop, 4, yBottom - yTop);
  ctx.fillStyle = '#e8eaf0'; ctx.fillRect(x, yTop, 2, yBottom - yTop);
}

function drawFlags(ctx, run, sprites, view, t) {
  const frame = Math.floor(t * 5) % 3;
  for (const f of run.flags) {
    const x = view.sx(f.x);
    if (x < -20 || x > view.W + 20) continue;
    const gy = view.sy(groundAt(run.terrain, f.x).y), top = gy - 48;
    drawPole(ctx, x, top, gy + 2);
    ctx.fillStyle = '#ffd21f'; ctx.fillRect(x - 1, top - 3, 4, 3);
    ctx.drawImage((f.reached ? sprites.flag.green : sprites.flag.white)[frame], x + 2, top + 1);
  }

  const fx = run.finishX, x = view.sx(fx);
  if (x < -60 || x > view.W + 60) return;
  const left = view.sx(fx - 2), right = view.sx(fx + 2) - 2;
  const top = view.sy(groundAt(run.terrain, fx).y) - 88;
  drawPole(ctx, left, top, view.sy(groundAt(run.terrain, fx - 2).y) + 2);
  drawPole(ctx, right, top, view.sy(groundAt(run.terrain, fx + 2).y) + 2);
  ctx.drawImage(sprites.banner, left + 2, top);
}
