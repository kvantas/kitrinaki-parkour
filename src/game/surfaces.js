// Ground materials. `friction` is the surface's μ (multiplied by the tyre grip),
// `roll` an extra rolling-resistance coefficient (soft ground eats speed),
// `deadly` ends the run on touch.

export const SURFACES = {
  grass: { friction: 1.0, roll: 0 },
  asphalt: { friction: 1.1, roll: 0 },
  rock: { friction: 1.0, roll: 0 },
  sand: { friction: 0.8, roll: 0.1 },
  snow: { friction: 0.5, roll: 0.03 },
  ice: { friction: 0.15, roll: 0 },
  oil: { friction: 0.15, roll: 0 },     // the city's ice: spilled oil
  glass: { friction: 0.15, roll: 0 },   // the volcano's: smooth volcanic glass
  regolith: { friction: 0.85, roll: 0.02 },
  metal: { friction: 0.8, roll: 0 },
  wood: { friction: 0.9, roll: 0 },
  lava: { friction: 1.0, roll: 0, deadly: true },
};

export const DEFAULT_SURFACE = 'grass';

// Segment/shape options for a surface; the name rides along in userData.
export function surfaceOpts(name) {
  const s = SURFACES[name];
  if (!s) throw new Error(`Unknown surface: ${name}`);
  return { friction: s.friction, userData: { surface: name } };
}

// The surface a shape is made of (terrain segments and level objects carry it in userData).
export const surfaceOf = shape => SURFACES[shape.userData?.surface] ?? null;
