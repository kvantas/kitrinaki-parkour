// Colours per world (1 Εξοχή, 2 Έρημος, 3 Χιόνια, 4 Πόλη, 5 Φεγγάρι, 6 Ηφαίστειο).
//   scene: which scenery to draw (see parallax.js; none = plain hills in these colours)
//   sky [top, bottom] · cloud [light, shade] (null = none) · stars (night sky)
//   far / mid / near: { fill, top } parallax layers (top = 1 px ridge highlight)
//   decor: what stands on the mid layer of the plain hills
//   ground: { fill, dark, light, stone } · grass: { top, mid, edge } (surface band)
//   dust: colour of wheel dust
//   sun: { x, y, r, color, glow, kind } in sky pixels (kind 'planet' = the Earth seen from the Moon)
//   caps: colour of the far peaks' tops (snow) · weather: ambient particles · shadow: deep-ground tint
//   flowers: colours dotted in the grass · blades: false = no grass blades on the surface
//   puddle: colour of the wet patches where it rains
//   airless: no exhaust smoke · night: headlight beams

export const PALETTES = {
  1: { scene: 'country',
    sun: { x: 318, y: 34, r: 9, color: '#fff8d0', glow: '#fffbe8' }, caps: '#f4f8ff', weather: 'pollen', shadow: '#2a1408', flowers: ['#ff5a7a', '#ffffff', '#ffd21f', '#c04af0'],
    sky: ['#4aa8f0', '#c4ecff'], cloud: ['#ffffff', '#d4e8f8'],
    far: { fill: '#8cb4d8', top: '#b4d2ec' }, mid: { fill: '#5ea86c', top: '#82c880' }, near: { fill: '#3f8f46', top: '#62b256' },
    ground: { fill: '#8a5a2b', dark: '#6a4220', light: '#a8703a', stone: '#a49484', bed: [[4, 6, '#3c2210', 0.4]] },
    grass: { top: '#8be050', mid: '#4caf3a', edge: '#2f7d2a' },
    dust: '#b88a56',
  },
  2: {
    sun: { x: 84, y: 112, r: 20, color: '#fff0b0', glow: '#ffd890' }, weather: 'sand', shadow: '#6a3410', blades: false,
    sky: ['#f0a050', '#fde4a8'], cloud: ['#fff0d0', '#f4cf98'],
    far: { fill: '#d98c5a', top: '#eeaa78' }, mid: { fill: '#c7753f', top: '#e09458' }, near: { fill: '#a85a2c', top: '#c97a44' },
    decor: { kind: 'cactus', a: '#3f7a3a', b: '#5a9a48', trunk: '#3f7a3a' },
    ground: { fill: '#e0a860', dark: '#c48a44', light: '#f2c47e', stone: '#b87a44' },
    grass: { top: '#f6d48a', mid: '#e8b868', edge: '#c48a44' },
    dust: '#f0c888',
  },
  3: {
    sun: { x: 292, y: 30, r: 7, color: '#ffffff', glow: '#f4faff' }, caps: '#ffffff', weather: 'snow', shadow: '#2c4c78',
    sky: ['#7ab4ec', '#e8f4ff'], cloud: ['#ffffff', '#cfe0f4'],
    far: { fill: '#a8c4e0', top: '#dcecfa' }, mid: { fill: '#8cb0d4', top: '#e6f2ff' }, near: { fill: '#6a94c0', top: '#d0e4f8' },
    decor: { kind: 'pine', a: '#2c5a58', b: '#e8f4ff', trunk: '#5a4030' },
    ground: { fill: '#c4d8ec', dark: '#9ab4d0', light: '#eaf4ff', stone: '#8aa4c4' },
    grass: { top: '#ffffff', mid: '#eaf4ff', edge: '#a8c4e0' },
    dust: '#ffffff',
  },
  4: { scene: 'city',
    sun: { x: 262, y: 74, r: 12, color: '#ffe8c0', glow: '#ffd0a0' }, weather: 'rain', puddle: '#a8b0d0', shadow: '#0c1020', blades: false,
    sky: ['#46547c', '#e0b49c'], cloud: ['#8c90ac', '#666e92'],
    far: { fill: '#6c7698', top: '#8c94b0' }, mid: { fill: '#343e5c', top: '#4c5878' }, near: { fill: '#3a4258', top: '#6a7490' },
    ground: { fill: '#555a64', dark: '#3c4048', light: '#6e747e', stone: '#82888f' },
    grass: { top: '#f2c230', mid: '#8a8f98', edge: '#2a2d33' },
    dust: '#a0a4aa',
  },
  5: {
    sun: { x: 304, y: 42, r: 14, kind: 'planet', glow: '#6a7ad0' }, shadow: '#140c24', blades: false, airless: true, night: true,
    sky: ['#0c0818', '#3c2860'], cloud: null, stars: true,
    far: { fill: '#4a3a70', top: '#6a58a0' }, mid: { fill: '#382c5c', top: '#54448a' }, near: { fill: '#281e44', top: '#40326c' },
    decor: { kind: 'rock', a: '#4c3e78', b: '#6a5a9c', trunk: '#4c3e78' },
    ground: { fill: '#6a6078', dark: '#4a4258', light: '#8a809a', stone: '#9a90a8' },
    grass: { top: '#aaa0ba', mid: '#8a809a', edge: '#4a4258' },
    dust: '#aaa0ba',
  },
  6: {
    sun: { x: 110, y: 92, r: 17, color: '#ffb060', glow: '#ff7a3a' }, caps: '#ff8a40', weather: 'embers', shadow: '#0c0404', blades: false, night: true,
    sky: ['#3a0c0c', '#e0602a'], cloud: ['#7a3a30', '#4a2020'],
    far: { fill: '#6a2420', top: '#a8402c' }, mid: { fill: '#4a1a18', top: '#7c2c20' }, near: { fill: '#341210', top: '#5a2018' },
    decor: { kind: 'rock', a: '#3a1614', b: '#7c2c20', trunk: '#3a1614' },
    ground: { fill: '#4a3836', dark: '#2e2220', light: '#6a524c', stone: '#7a625c' },
    grass: { top: '#ff7a30', mid: '#c4401c', edge: '#4a1a10' },
    dust: '#8a6a60',
  },
};

// Palette for a level: trackDef.world if given, else the number before the dash in its id.
export function paletteFor(trackDef) {
  const world = trackDef.world ?? parseInt(String(trackDef.id ?? '1'), 10);
  return PALETTES[world] ?? PALETTES[1];
}
