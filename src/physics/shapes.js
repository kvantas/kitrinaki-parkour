// Collision shapes. All geometry is in metres, y axis points up.
// Each shape keeps its local geometry plus a cached world-space copy that
// update(body) refreshes after the body moves.

let nextShapeId = 1;

class Shape {
  constructor(opts = {}) {
    this.id = nextShapeId++;
    this.body = null;
    this.friction = opts.friction ?? 0.6;
    this.restitution = opts.restitution ?? 0;
    this.density = opts.density ?? 1;
    this.isSensor = opts.isSensor ?? false;
    // Collision filtering (same rules as Box2D): shapes with the same
    // non-zero group always collide (>0) or never collide (<0); otherwise
    // category/mask bits decide.
    this.group = opts.group ?? 0;
    this.category = opts.category ?? 1;
    this.mask = opts.mask ?? 0xffff;
    this.userData = opts.userData ?? null;
    this.touching = []; // sensors only: shapes overlapped during the last step
    this.minX = 0; this.minY = 0; this.maxX = 0; this.maxY = 0;
  }
}

export function shouldCollide(a, b) {
  if (a.body === b.body) return false;
  if (a.group !== 0 && a.group === b.group) return a.group > 0;
  return (a.category & b.mask) !== 0 && (b.category & a.mask) !== 0;
}

export class Circle extends Shape {
  constructor(radius, opts = {}) {
    super(opts);
    this.type = 'circle';
    this.radius = radius;
    this.lx = opts.x ?? 0;
    this.ly = opts.y ?? 0;
    this.wx = 0; this.wy = 0;
  }

  update(b) {
    this.wx = b.x + b.cos * this.lx - b.sin * this.ly;
    this.wy = b.y + b.sin * this.lx + b.cos * this.ly;
    const r = this.radius;
    this.minX = this.wx - r; this.maxX = this.wx + r;
    this.minY = this.wy - r; this.maxY = this.wy + r;
  }

  // Mass and moment of inertia about the body origin.
  massData() {
    const r = this.radius;
    const mass = this.density * Math.PI * r * r;
    return { mass, inertia: mass * (0.5 * r * r + this.lx * this.lx + this.ly * this.ly) };
  }
}

export class Polygon extends Shape {
  // verts: convex polygon [{x, y}, ...] in body-local coordinates (any winding).
  constructor(verts, opts = {}) {
    super(opts);
    this.type = 'polygon';
    let area2 = 0;
    for (let i = 0; i < verts.length; i++) {
      const p = verts[i], q = verts[(i + 1) % verts.length];
      area2 += p.x * q.y - p.y * q.x;
    }
    const v = verts.map(p => ({ x: p.x, y: p.y }));
    if (area2 < 0) v.reverse(); // store counter-clockwise
    this.verts = v;
    this.normals = v.map((p, i) => {
      const q = v[(i + 1) % v.length];
      const ex = q.x - p.x, ey = q.y - p.y, len = Math.hypot(ex, ey);
      return { x: ey / len, y: -ex / len }; // outward for CCW
    });
    this.wverts = v.map(() => ({ x: 0, y: 0 }));
    this.wnormals = v.map(() => ({ x: 0, y: 0 }));
  }

  static box(halfWidth, halfHeight, opts = {}) {
    const cx = opts.x ?? 0, cy = opts.y ?? 0, a = opts.angle ?? 0;
    const c = Math.cos(a), s = Math.sin(a);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const x = sx * halfWidth, y = sy * halfHeight;
      return { x: cx + c * x - s * y, y: cy + s * x + c * y };
    });
    return new Polygon(corners, opts);
  }

  update(b) {
    const c = b.cos, s = b.sin;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < this.verts.length; i++) {
      const p = this.verts[i], w = this.wverts[i], n = this.normals[i], wn = this.wnormals[i];
      w.x = b.x + c * p.x - s * p.y;
      w.y = b.y + s * p.x + c * p.y;
      wn.x = c * n.x - s * n.y;
      wn.y = s * n.x + c * n.y;
      if (w.x < minX) minX = w.x; if (w.x > maxX) maxX = w.x;
      if (w.y < minY) minY = w.y; if (w.y > maxY) maxY = w.y;
    }
    this.minX = minX; this.minY = minY; this.maxX = maxX; this.maxY = maxY;
  }

  area() {
    let a = 0;
    for (let i = 0; i < this.verts.length; i++) {
      const p = this.verts[i], q = this.verts[(i + 1) % this.verts.length];
      a += 0.5 * (p.x * q.y - p.y * q.x);
    }
    return a;
  }

  // Mass and moment of inertia about the body origin (triangle fan from the origin).
  massData() {
    let area = 0, inertia = 0;
    for (let i = 0; i < this.verts.length; i++) {
      const p = this.verts[i], q = this.verts[(i + 1) % this.verts.length];
      const d = p.x * q.y - p.y * q.x;
      area += 0.5 * d;
      inertia += (d / 12) * (p.x * p.x + p.x * q.x + q.x * q.x + p.y * p.y + p.y * q.y + q.y * q.y);
    }
    return { mass: this.density * area, inertia: this.density * inertia };
  }
}

// One-sided static segment (terrain). The solid side is on the RIGHT of the
// direction a→b, so a polyline drawn left→right has its free side facing up.
// prev/next link to neighbouring segments of the same polyline so that wheels
// roll smoothly over the joins (no double contacts at shared vertices).
export class Segment extends Shape {
  constructor(ax, ay, bx, by, opts = {}) {
    super(opts);
    this.type = 'segment';
    this.ax = ax; this.ay = ay; this.bx = bx; this.by = by;
    const ex = bx - ax, ey = by - ay, len = Math.hypot(ex, ey);
    this.length = len;
    this.nx = -ey / len; this.ny = ex / len; // free-side normal
    this.prev = null; this.next = null;
    // The segment as a 2-vertex CCW "polygon" for polygon-vs-segment tests.
    this.pverts = [{ x: bx, y: by }, { x: ax, y: ay }];
    this.pnormals = [{ x: this.nx, y: this.ny }, { x: -this.nx, y: -this.ny }];
    this.minX = Math.min(ax, bx); this.maxX = Math.max(ax, bx);
    this.minY = Math.min(ay, by); this.maxY = Math.max(ay, by);
  }

  update() {} // static: world geometry never changes

  massData() { return { mass: 0, inertia: 0 }; }
}
