// Builds terrain polylines from a list of pieces, drawn left → right.
//
//   { start: { x, y }, killY, pieces: [
//       { type: 'flat',    len },
//       { type: 'slope',   len, rise },            straight line (rise < 0 = down)
//       { type: 'hill',    len, height },          smooth bump (height < 0 = dip)
//       { type: 'kicker',  len, rise },            jump ramp, gets steeper towards the lip
//       { type: 'landing', len, drop },            down slope, steep first then flat
//       { type: 'bumps',   len, height, count },
//       { type: 'gap',     len, rise = 0 },        pit; ground continues len further on
//   ] }
//
// Pits and the two ends get vertical walls so the ground is closed.

const STEP = 0.5; // m between points on curved pieces
const WALL = 40;  // height of the end walls (m)

export function buildTerrain(def) {
  const killY = def.killY ?? def.start.y - 30;
  const bottom = killY - 5;
  const polylines = [];
  let x = def.start.x, y = def.start.y;
  let line = [{ x, y: y + WALL }, { x, y }];

  const curve = (len, fn) => {
    const n = Math.max(1, Math.ceil(len / STEP));
    const x0 = x, y0 = y;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      line.push({ x: x0 + len * t, y: y0 + fn(t) });
    }
    x = x0 + len; y = line[line.length - 1].y;
  };

  for (const p of def.pieces) {
    switch (p.type) {
      case 'flat': curve(p.len, () => 0); break;
      case 'slope': curve(p.len, t => p.rise * t); break;
      case 'hill': curve(p.len, t => p.height * 0.5 * (1 - Math.cos(2 * Math.PI * t))); break;
      case 'kicker': curve(p.len, t => p.rise * (1 - Math.cos(0.5 * Math.PI * t))); break;
      case 'landing': curve(p.len, t => -p.drop * Math.sin(0.5 * Math.PI * t)); break;
      case 'bumps': {
        const count = p.count ?? 4;
        curve(p.len, t => p.height * 0.5 * (1 - Math.cos(2 * Math.PI * count * t)));
        break;
      }
      case 'gap':
        line.push({ x, y: bottom });
        polylines.push(line);
        x += p.len; y += p.rise ?? 0;
        line = [{ x, y: bottom }, { x, y }];
        break;
      default: throw new Error(`Unknown terrain piece: ${p.type}`);
    }
  }
  line.push({ x, y: y + WALL });
  polylines.push(line);

  return { polylines, killY, startX: def.start.x, endX: x };
}

export function addTerrainToWorld(world, terrain, opts = {}) {
  for (const line of terrain.polylines) world.addPolyline(line, opts);
}

// Height of the highest ground surface at x (ignores walls), or -Infinity over a pit.
export function groundAt(terrain, x) {
  let best = -Infinity, slope = 0;
  for (const line of terrain.polylines) {
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1];
      if (b.x <= a.x || x < a.x || x > b.x) continue;
      const k = (b.y - a.y) / (b.x - a.x);
      const yy = a.y + k * (x - a.x);
      if (yy > best) { best = yy; slope = k; }
    }
  }
  return { y: best, angle: Math.atan(slope) };
}
