// Draws one frame: sky, parallax, terrain, level objects, collectibles, car, effects.
// Reads the Run only; bodies are interpolated between the last two physics steps.

import { groundAt } from '../game/terrain.js';
import { paletteFor } from './palettes.js';
import { sceneFor, drawParallax } from './parallax.js';
import { drawGround, drawShadow } from './ground.js';
import { coinShift, drawLoopFront, drawLoops, loopDepth } from './loops.js';
import { drawWeather } from './weather.js';
import { drawForeground } from './underground.js';
import { drawObjects, interpolated } from './objects.js';
import { drawBody, getSprites, onCar, wheelFrame } from './sprites.js';
import { drawRopeFront } from './ropebridge.js';
import { drawDebug } from './debugOverlay.js';
import { drawMiniWorld, drawMiniFront } from './minigames.js';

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
  const pal = paletteFor(run.trackDef), scene = sceneFor(pal);
  const sprites = getSprites(run.car.spec);
  for (const s of [sprites.car, ...Object.values(sprites.driver.faces)]) s.prepare();
  const view = makeView(ctx, run.camera, fx.shake.offset());
  ctx.imageSmoothingEnabled = false;

  drawParallax(ctx, scene, run.camera.x, run.camera.y, run.trackDef.start.y + 1.5, fx.t);
  drawWeather(ctx, pal.weather, view, fx.t, 0);
  const tops = drawGround(ctx, run, pal, view, fx.t, scene.def.buried);
  drawLoops(ctx, run, pal, view);
  if (run.car.state === 'driving') {
    const c = interpolated(run.car.chassis, alpha);
    drawShadow(ctx, view.sx(c.x), view.sy(c.y), Math.round(sprites.carWidth * 0.5));
  }
  drawObjects(ctx, run, view, alpha, fx.t, pal);
  drawFlags(ctx, run, sprites, view, fx.t);
  drawCoins(ctx, run, sprites, view, fx.t);
  if (mini) drawMiniWorld(ctx, mini, view, fx.t, alpha);
  fx.draw(ctx, view, 0);
  if (mini?.ghost) {
    ctx.globalAlpha = GHOST_ALPHA;
    drawCar(ctx, mini.ghost, getSprites(mini.ghost.car.spec), shifted(view, loopDepth(mini.ghost)), alpha);
    ctx.globalAlpha = 1;
  }
  const onLoop = fx.depth ?? loopDepth(run), carView = shifted(view, onLoop), at = interpolated(run.car.chassis, alpha);
  drawCar(ctx, run, sprites, carView, alpha, pal, fx.driver);
  drawRopeFront(ctx, run, view, alpha, pal, fx.t);
  if (onLoop) drawLoopFront(ctx, run, pal, view, carView.sx(at.x), carView.sy(at.y), onLoop.depth);
  fx.draw(ctx, view, 1);
  if (mini) drawMiniFront(ctx, mini, view, fx.t);
  drawWeather(ctx, pal.weather, view, fx.t, 1, tops);
  if (scene.def.fore) drawForeground(ctx, scene.def.fore, tops, view);

  if (fx.flash > 0) {
    ctx.globalAlpha = Math.ceil(fx.flash * 4) / 5;
    ctx.fillStyle = '#fff8e0';
    ctx.fillRect(0, 0, view.W, view.H);
    ctx.globalAlpha = 1;
  }
  if (fx.debug) drawDebug(ctx, run, view, alpha, fx.fps);
}

// The view for something riding on a loop: moved to its lane (see loops.js).
function shifted(view, on) {
  if (!on?.depth) return view;
  const dx = Math.round(on.slant.x * on.depth), dy = Math.round(on.slant.y * on.depth);
  return { ...view, sx: x => view.sx(x) + dx, sy: y => view.sy(y) + dy };
}

// Headlight beam: strips widening ahead of the lamp, faint enough to read as light.
const BEAM = 6;
function drawBeam(ctx, head) {
  ctx.fillStyle = '#fff6c8';
  for (let k = 0; k < BEAM; k++) {
    ctx.globalAlpha = 0.16 - k * 0.022;
    ctx.fillRect(Math.round(head.x) + 1 + k * 7, Math.round(head.y) - 1 - k, 7, 2 + 2 * k);
  }
}

// Spring strut between the body and a wheel, seen when the suspension stretches.
function drawStrut(ctx, car, c, wheel, p, view) {
  const x = wheel.x, y = wheel.y + 0.28, cos = Math.cos(c.angle), sin = Math.sin(c.angle);
  const x0 = view.sx(c.x + x * cos - y * sin), y0 = view.sy(c.y + x * sin + y * cos), x1 = view.sx(p.x), y1 = view.sy(p.y);
  const n = Math.max(1, Math.abs(y1 - y0), Math.abs(x1 - x0));
  for (let i = 0; i <= n; i++) {
    ctx.fillStyle = i % 3 ? '#4a4650' : '#c8ccd4';
    ctx.fillRect(Math.round(x0 + (x1 - x0) * i / n) - 1, Math.round(y0 + (y1 - y0) * i / n), 3, 1);
  }
}

function drawCar(ctx, run, sprites, view, alpha, pal = null, driver = null) {
  const car = run.car;
  if (car.state === 'driving') {
    const c = interpolated(car.chassis, alpha), x = view.sx(c.x), y = view.sy(c.y), { brake, head } = sprites.lights;
    car.wheels.forEach((w, i) => drawStrut(ctx, car, c, car.spec.wheels[i], interpolated(w.body, alpha), view));
    const a0 = ctx.globalAlpha;
    if (pal?.night) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-c.angle);
      drawBeam(ctx, head);
      ctx.restore();
    }
    drawBody(ctx, sprites, x, y, c.angle, driver);
    if (car.input?.brake) {   // brake lights glow
      const b = onCar(x, y, c.angle, brake.x, brake.y), bx = Math.round(b.x), by = Math.round(b.y);
      ctx.globalAlpha = a0 * 0.45; ctx.fillStyle = '#ff3a2a'; ctx.fillRect(bx - 3, by - 2, 5, 5);
      ctx.globalAlpha = a0; ctx.fillStyle = '#ffb0a0'; ctx.fillRect(bx - 1, by - 1, 2, 2);
    }
  }
  for (const w of car.wheels) {
    const p = interpolated(w.body, alpha);
    const frame = wheelFrame(sprites, p.angle);
    ctx.drawImage(frame, view.sx(p.x) - frame.width / 2, view.sy(p.y) - frame.height / 2);
  }
}

// Four-point sparkle: a plus whose arms are `arm` px long.
export function sparkle(ctx, x, y, arm, color = '#ffffff') {
  ctx.fillStyle = color;
  ctx.fillRect(x - arm, y, 2 * arm + 1, 1);
  ctx.fillRect(x, y - arm, 1, 2 * arm + 1);
}

function drawCoins(ctx, run, sprites, view, t) {
  const { W } = view, coins = run.coins;
  for (let i = 0; i < coins.length; i++) {
    const c = coins[i];
    if (c.got) continue;
    const shift = coinShift(run.terrain, c), x = view.sx(c.x) + shift.x;
    if (x < -8 || x > W + 8) continue;
    const frame = sprites.coin[Math.floor(t * 9 + i * 0.7) % sprites.coin.length];
    const y = view.sy(c.y) + shift.y - 6 + Math.round(Math.sin(t * 3 + c.x));
    ctx.drawImage(frame, x - 6, y);
    const glint = (t * 0.8 + i * 0.37) % 2.4;   // now and then a glint runs over the coin
    if (glint < 0.2) sparkle(ctx, x - 3, y + 3, glint < 0.1 ? 1 : 2);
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
