// Prototype renderer (step 2): flat-coloured shapes on a low-res canvas.
// Step 4 replaces it with pixel-art sprites.

import { groundAt } from '../game/terrain.js';

export const PX_PER_M = 16;

const lerp = (a, b, t) => a + (b - a) * t;

export function render(ctx, run, alpha) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const cam = run.camera;
  const sx = x => Math.round((x - cam.x) * PX_PER_M + W / 2);
  const sy = y => Math.round(H / 2 - (y - cam.y) * PX_PER_M);

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#6ec6ff');
  sky.addColorStop(1, '#d8f1ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Terrain
  const left = cam.x - W / 2 / PX_PER_M - 1, right = cam.x + W / 2 / PX_PER_M + 1;
  for (const line of run.terrain.polylines) {
    if (line[line.length - 1].x < left || line[0].x > right) continue;
    if (line.kind === 'loop') { strokeLoop(ctx, line, sx, sy); continue; }
    ctx.beginPath();
    ctx.moveTo(sx(line[0].x), H + 10);
    for (const p of line) ctx.lineTo(sx(p.x), sy(p.y));
    ctx.lineTo(sx(line[line.length - 1].x), H + 10);
    ctx.closePath();
    ctx.fillStyle = '#8a5a2b';
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < line.length; i++) {
      const p = line[i];
      if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
    }
    ctx.strokeStyle = '#4caf3a';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  drawFlags(ctx, run, sx, sy, left, right);
  drawCoins(ctx, run, sx, sy);

  // Bodies (interpolated between the last two physics steps)
  for (const b of run.world.bodies) {
    if (b.type === 'static') continue;
    const x = lerp(b.prevX ?? b.x, b.x, alpha), y = lerp(b.prevY ?? b.y, b.y, alpha);
    const a = lerp(b.prevAngle ?? b.angle, b.angle, alpha);
    const c = Math.cos(a), s = Math.sin(a);
    for (const shape of b.shapes) {
      if (shape.isSensor) continue;
      if (shape.type === 'polygon') {
        ctx.beginPath();
        shape.verts.forEach((v, i) => {
          const px = sx(x + c * v.x - s * v.y), py = sy(y + s * v.x + c * v.y);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = run.car.spec.color;
        ctx.fill();
        ctx.strokeStyle = '#5a4a10';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (shape.type === 'circle') {
        const r = shape.radius * PX_PER_M;
        ctx.beginPath();
        ctx.arc(sx(x), sy(y), r, 0, Math.PI * 2);
        ctx.fillStyle = '#222';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx(x), sy(y), r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#aaa';
        ctx.fill();
        // spoke, so you can see it spin
        ctx.beginPath();
        ctx.moveTo(sx(x), sy(y));
        ctx.lineTo(sx(x + c * shape.radius * 0.9), sy(y + s * shape.radius * 0.9));
        ctx.strokeStyle = '#ddd';
        ctx.stroke();
      }
    }
  }

  // Explosion particles
  for (const p of run.particles) {
    ctx.globalAlpha = 1 - p.age / p.life;
    ctx.fillStyle = p.color;
    ctx.fillRect(sx(p.x), sy(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;

  if (run.flash > 0) {
    ctx.fillStyle = `rgba(255, 240, 200, ${run.flash * 0.7})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// Loops are open arcs: a thick band, not a filled shape.
function strokeLoop(ctx, line, sx, sy) {
  const path = () => {
    ctx.beginPath();
    line.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))));
  };
  path(); ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 6; ctx.stroke();
  path(); ctx.strokeStyle = '#4caf3a'; ctx.lineWidth = 2; ctx.stroke();
}

function drawCoins(ctx, run, sx, sy) {
  for (const c of run.coins) {
    if (c.got) continue;
    ctx.beginPath();
    ctx.arc(sx(c.x), sy(c.y), 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd21f';
    ctx.fill();
    ctx.strokeStyle = '#a06800';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawFlags(ctx, run, sx, sy, left, right) {
  const pole = (x, h) => {
    const y = groundAt(run.terrain, x).y;
    ctx.fillStyle = '#ddd';
    ctx.fillRect(sx(x) - 1, sy(y + h), 2, h * PX_PER_M);
    return y;
  };
  for (const f of run.flags) {
    if (f.x < left || f.x > right) continue;
    const y = pole(f.x, 3);
    ctx.fillStyle = f.reached ? '#3ad04a' : '#ffffff';
    ctx.fillRect(sx(f.x) + 1, sy(y + 3), 14, 9);
  }
  const fx = run.finishX;
  if (fx < left || fx > right) return;
  const y = pole(fx, 5);
  // checkered banner
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#fff' : '#111';
      ctx.fillRect(sx(fx) + 1 + i * 6, sy(y + 5) + j * 6, 6, 6);
    }
  }
}
