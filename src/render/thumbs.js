// Small pictures of the worlds for the menu: a cut-out of the real scenery with a strip of ground.

import { sceneFor, drawParallax } from './parallax.js';
import { makeCanvas } from './sprites.js';
import { BASE_W, H } from './pixels.js';

const CUT = { x: 150, y: 62, ground: 9 };   // place of the cut-out on the screen, px of ground
// Camera position (m) that shows the landmark of each scene, and px the cut-out moves up.
const VIEW = { country: [88, 0], desert: [92, 0], snow: [79, 0], city: [84, 0], moon: [110, 6], volcano: [14, 26] };
const pictures = new Map();
let queue = Promise.resolve();

// Building a scene takes a moment, so pictures not seen yet are made one per tick.
export function drawThumb(canvas, pal) {
  const show = () => canvas.getContext('2d').drawImage(pictures.get(pal), 0, 0);
  if (pictures.has(pal)) return show();
  queue = queue.then(() => new Promise(done => setTimeout(done, 20))).then(() => {
    if (!pictures.has(pal)) pictures.set(pal, picture(pal, canvas.width, canvas.height));
    show();
  });
}

function picture(pal, w, h) {
  const [camX, up] = VIEW[pal.scene], full = makeCanvas(BASE_W, H), out = makeCanvas(w, h), g = out.getContext('2d');
  drawParallax(full.getContext('2d'), sceneFor(pal), camX, 0, 0, 3);
  g.drawImage(full, -CUT.x, up - CUT.y);
  const y = h - CUT.ground;
  [[pal.ground.fill, 0, CUT.ground], [pal.grass.edge, 0, 4], [pal.grass.mid, 0, 3], [pal.grass.top, 0, 1]].forEach(([color, dy, dh]) => { g.fillStyle = color; g.fillRect(0, y + dy, w, dh); });
  return out;
}
