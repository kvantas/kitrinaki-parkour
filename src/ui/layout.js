// Stage scaling. Pure: sizes in, scale out.

// Integer scale keeps pixels crisp, but only while it fills at least `minFill` of the space the
// fractional fit would; otherwise (a phone in landscape) the fractional fit wins.
export function fitScale(availW, availH, canvasW, canvasH, minFill = 0.85) {
  const fit = Math.min(availW / canvasW, availH / canvasH);
  if (!(fit > 0)) return 1;
  const whole = Math.floor(fit);
  return whole >= 1 && whole >= fit * minFill ? whole : fit;
}

// Width of the picture in canvas pixels: a screen wider than 16:9 shows more of the track instead of
// bars at the sides. Even, because the camera is at its middle; rounded up, so no thin bar is left.
export const viewWidth = (availW, scale, min, max) => Math.max(min, Math.min(max, Math.ceil(availW / scale / 2 - 0.01) * 2));

// How much a menu panel can grow (never shrink) to fill the screen, leaving room for its border and shadow.
export function panelZoom(panelW, panelH, availW, availH, max = 1.8) {
  const fit = Math.min(availW * 0.95 / panelW, availH * 0.94 / panelH);
  return fit > 1 ? Math.min(fit, max) : 1;
}

// Portrait on a touch device: the game asks for a landscape device.
export const needsRotate = (touch, w, h) => touch && h > w;

// Is (x, y) inside the rect? (A pedal pointer that slides off releases the pedal.)
export const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
