// Stage scaling. Pure: sizes in, scale out.

// Integer scale keeps pixels crisp, but only while it fills at least `minFill` of the space the
// fractional fit would; otherwise (a phone in landscape) the fractional fit wins.
export function fitScale(availW, availH, canvasW, canvasH, minFill = 0.85) {
  const fit = Math.min(availW / canvasW, availH / canvasH);
  if (!(fit > 0)) return 1;
  const whole = Math.floor(fit);
  return whole >= 1 && whole >= fit * minFill ? whole : fit;
}

// Portrait on a touch device: the game asks for a landscape device.
export const needsRotate = (touch, w, h) => touch && h > w;

// Is (x, y) inside the rect? (A pedal pointer that slides off releases the pedal.)
export const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
