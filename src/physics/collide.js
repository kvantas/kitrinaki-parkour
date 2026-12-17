// Narrow-phase collision. Every function returns a manifold
//   { nx, ny, points: [{ x, y, sep, id }] }
// whose normal points from the first shape to the second, or null.
// sep < 0 means penetration. Contacts up to MARGIN apart are kept as
// "speculative" contacts so fast bodies do not tunnel or jitter.

export const MARGIN = 0.01;

const RANK = { segment: 0, polygon: 1, circle: 2 };

// Returns { a, b, nx, ny, points } with a/b possibly swapped so that the
// normal points from a to b, or null.
export function collideShapes(s1, s2) {
  let a = s1, b = s2;
  if (RANK[a.type] > RANK[b.type]) { a = s2; b = s1; }
  let m = null;
  switch (a.type + ':' + b.type) {
    case 'segment:circle': m = segmentCircle(a, b); break;
    case 'segment:polygon': m = segmentPolygon(a, b); break;
    case 'polygon:circle': m = polygonCircle(a.wverts, a.wnormals, b); break;
    case 'polygon:polygon': m = polygons(a.wverts, a.wnormals, b.wverts, b.wnormals); break;
    case 'circle:circle': m = circles(a, b); break;
    default: return null; // segment:segment never collides
  }
  if (!m) return null;
  m.a = a; m.b = b;
  return m;
}

function circles(a, b) {
  const dx = b.wx - a.wx, dy = b.wy - a.wy;
  const r = a.radius + b.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 > (r + MARGIN) * (r + MARGIN)) return null;
  const d = Math.sqrt(d2);
  const nx = d > 1e-9 ? dx / d : 0, ny = d > 1e-9 ? dy / d : 1;
  const sep = d - r;
  const k = a.radius + 0.5 * sep;
  return { nx, ny, points: [{ x: a.wx + nx * k, y: a.wy + ny * k, sep, id: 0 }] };
}

function circleResult(nx, ny, cx, cy, r, sep, id) {
  const k = r + 0.5 * sep;
  return { nx, ny, points: [{ x: cx - nx * k, y: cy - ny * k, sep, id }] };
}

function segmentCircle(s, c) {
  const qx = c.wx, qy = c.wy, r = c.radius;
  const d = (qx - s.ax) * s.nx + (qy - s.ay) * s.ny; // signed distance to the line
  if (d < -0.5 * r || d > r + MARGIN) return null;    // behind (one-sided) or too far

  const ex = s.bx - s.ax, ey = s.by - s.ay;
  const v = (qx - s.ax) * ex + (qy - s.ay) * ey;
  const u = (s.bx - qx) * ex + (s.by - qy) * ey;

  let px, py, id;
  if (v <= 0) {
    if (s.prev) return null; // the previous segment owns this vertex
    px = s.ax; py = s.ay; id = 1;
  } else if (u <= 0) {
    const n = s.next;
    if (n && (qx - n.ax) * (n.bx - n.ax) + (qy - n.ay) * (n.by - n.ay) > 0) return null; // next face owns it
    px = s.bx; py = s.by; id = 2;
  } else {
    return circleResult(s.nx, s.ny, qx, qy, r, d - r, 0);
  }
  // Vertex region
  if (d < 0) return null;
  const dx = qx - px, dy = qy - py, dist = Math.hypot(dx, dy);
  if (dist > r + MARGIN || dist < 1e-9) return null;
  return circleResult(dx / dist, dy / dist, qx, qy, r, dist - r, id);
}

function polygonCircle(verts, normals, c) {
  const cx = c.wx, cy = c.wy, r = c.radius, n = verts.length;
  let sepMax = -Infinity, ni = 0;
  for (let i = 0; i < n; i++) {
    const s = normals[i].x * (cx - verts[i].x) + normals[i].y * (cy - verts[i].y);
    if (s > r + MARGIN) return null;
    if (s > sepMax) { sepMax = s; ni = i; }
  }
  const v1 = verts[ni], v2 = verts[(ni + 1) % n], fn = normals[ni];
  if (sepMax < 1e-9) return circleResult(fn.x, fn.y, cx, cy, r, sepMax - r, ni); // centre inside

  const u1 = (cx - v1.x) * (v2.x - v1.x) + (cy - v1.y) * (v2.y - v1.y);
  const u2 = (cx - v2.x) * (v1.x - v2.x) + (cy - v2.y) * (v1.y - v2.y);
  let vx, vy;
  if (u1 <= 0) { vx = v1.x; vy = v1.y; }
  else if (u2 <= 0) { vx = v2.x; vy = v2.y; }
  else return circleResult(fn.x, fn.y, cx, cy, r, sepMax - r, ni);

  const dx = cx - vx, dy = cy - vy, dist = Math.hypot(dx, dy);
  if (dist > r + MARGIN || dist < 1e-9) return null;
  return circleResult(dx / dist, dy / dist, cx, cy, r, dist - r, 100 + ni);
}

// Largest separation of polygon B along the face normals of polygon A.
let sepEdge = 0;
function maxSeparation(vA, nA, vB) {
  let best = -Infinity;
  for (let i = 0; i < vA.length; i++) {
    const nx = nA[i].x, ny = nA[i].y, ox = vA[i].x, oy = vA[i].y;
    let si = Infinity;
    for (let j = 0; j < vB.length; j++) {
      const d = nx * (vB[j].x - ox) + ny * (vB[j].y - oy);
      if (d < si) si = d;
    }
    if (si > best) { best = si; sepEdge = i; }
  }
  return best;
}

// Keep the part of segment (p0, p1) where n·p <= offset.
function clip(p0, p1, nx, ny, offset) {
  const d0 = nx * p0.x + ny * p0.y - offset;
  const d1 = nx * p1.x + ny * p1.y - offset;
  const out = [];
  if (d0 <= 0) out.push(p0);
  if (d1 <= 0) out.push(p1);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    out.push({ x: p0.x + t * (p1.x - p0.x), y: p0.y + t * (p1.y - p0.y), id: d0 > 0 ? p0.id : p1.id });
  }
  return out;
}

// Convex polygon vs convex polygon (SAT + reference-face clipping).
function polygons(vA, nA, vB, nB) {
  const sA = maxSeparation(vA, nA, vB), eA = sepEdge;
  if (sA > MARGIN) return null;
  const sB = maxSeparation(vB, nB, vA), eB = sepEdge;
  if (sB > MARGIN) return null;

  let ref, refN, inc, incN, e1, flip;
  if (sB > sA + 0.0005) { ref = vB; refN = nB; inc = vA; incN = nA; e1 = eB; flip = true; }
  else { ref = vA; refN = nA; inc = vB; incN = nB; e1 = eA; flip = false; }

  const n1x = refN[e1].x, n1y = refN[e1].y;
  let i1 = 0, minDot = Infinity;
  for (let i = 0; i < incN.length; i++) {
    const d = n1x * incN[i].x + n1y * incN[i].y;
    if (d < minDot) { minDot = d; i1 = i; }
  }
  const i2 = (i1 + 1) % inc.length;
  const v11 = ref[e1], v12 = ref[(e1 + 1) % ref.length];
  let tx = v12.x - v11.x, ty = v12.y - v11.y;
  const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;

  const front = n1x * v11.x + n1y * v11.y;
  let pts = clip({ x: inc[i1].x, y: inc[i1].y, id: i1 }, { x: inc[i2].x, y: inc[i2].y, id: i2 },
    -tx, -ty, -(tx * v11.x + ty * v11.y));
  if (pts.length < 2) return null;
  pts = clip(pts[0], pts[1], tx, ty, tx * v12.x + ty * v12.y);
  if (pts.length < 2) return null;

  const points = [];
  for (const p of pts) {
    const sep = n1x * p.x + n1y * p.y - front;
    if (sep <= MARGIN) {
      points.push({ x: p.x - 0.5 * sep * n1x, y: p.y - 0.5 * sep * n1y, sep, id: (flip ? 1 << 16 : 0) | (e1 << 8) | p.id });
    }
  }
  if (!points.length) return null;
  return flip ? { nx: -n1x, ny: -n1y, points } : { nx: n1x, ny: n1y, points };
}

function segmentPolygon(s, p) {
  // Ignore polygons whose centre is behind the one-sided segment.
  const b = p.body;
  if ((b.x - s.ax) * s.nx + (b.y - s.ay) * s.ny < 0) return null;
  const m = polygons(s.pverts, s.pnormals, p.wverts, p.wnormals);
  if (!m || m.nx * s.nx + m.ny * s.ny < 0) return null;
  return m;
}
