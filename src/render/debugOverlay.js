// F3 overlay: physics shape outlines of the moving bodies (car, platforms, seesaws, planks),
// the zones of boost and spring pads, and contact points.

import { groundAt } from '../game/terrain.js';

export function drawDebug(ctx, run, view, alpha, fps = 0) {
  ctx.font = '8px monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#000'; ctx.fillText(`${Math.round(fps)} FPS`, 3, 21);
  ctx.fillStyle = '#00ff66'; ctx.fillText(`${Math.round(fps)} FPS`, 2, 20);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#00ff66';
  for (const b of run.world.bodies) {
    if (b.type === 'static') continue;
    const x = (b.prevX ?? b.x) + (b.x - (b.prevX ?? b.x)) * alpha, y = (b.prevY ?? b.y) + (b.y - (b.prevY ?? b.y)) * alpha;
    const a = (b.prevAngle ?? b.angle) + (b.angle - (b.prevAngle ?? b.angle)) * alpha;
    const c = Math.cos(a), s = Math.sin(a);
    for (const shape of b.shapes) {
      ctx.beginPath();
      if (shape.type === 'polygon') {
        shape.verts.forEach((v, i) => {
          const px = view.sx(x + c * v.x - s * v.y) + 0.5, py = view.sy(y + s * v.x + c * v.y) + 0.5;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.closePath();
      } else if (shape.type === 'circle') {
        ctx.arc(view.sx(x) + 0.5, view.sy(y) + 0.5, shape.radius * 16, 0, Math.PI * 2);
      }
      ctx.strokeStyle = shape.isSensor ? '#ff44ff' : '#00ff66';
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#ffd21f';
  for (const o of run.objects) {
    if (o.def.type !== 'boost' && o.def.type !== 'spring') continue;
    const { x, len } = o.d, y = view.sy(groundAt(run.terrain, x + len / 2).y);
    ctx.strokeRect(view.sx(x) + 0.5, y - 8.5, len * 16, 8);
  }
  ctx.fillStyle = '#ff2020';
  for (const c of run.world.contacts) for (const p of c.points) ctx.fillRect(view.sx(p.x) - 1, view.sy(p.y) - 1, 3, 3);
}
