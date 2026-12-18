// On-screen pedals: left = brake/reverse, right = gas. Multi-touch with Pointer Events;
// a pointer that slides off its pedal releases it, as does pointercancel.

import { inside } from './layout.js';

// pedals: { gas: element, brake: element }; state: the Input's `touch` object.
export function setupPedals(pedals, state) {
  for (const [key, el] of Object.entries(pedals)) {
    const held = new Set();                     // pointer ids pressing this pedal
    const sync = () => { state[key] = held.size > 0; el.classList.toggle('on', held.size > 0); };
    const release = e => { held.delete(e.pointerId); sync(); };
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      held.add(e.pointerId);
      sync();
      try { el.setPointerCapture(e.pointerId); } catch { /* not capturable: the pedal still works */ }
    });
    el.addEventListener('pointermove', e => {
      if (!held.has(e.pointerId)) return;
      if (!inside(el.getBoundingClientRect(), e.clientX, e.clientY)) release(e);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, release);
  }
}

// True on touch-first devices; `onTouch` also fires after the first real touch (hybrids).
export function detectTouch(onTouch) {
  if (matchMedia('(pointer: coarse)').matches) onTouch();
  else addEventListener('touchstart', onTouch, { once: true, passive: true });
}
