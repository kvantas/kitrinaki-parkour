// On-screen pedals: left = brake/reverse, right = gas. Multi-touch with Pointer Events;
// a pointer that slides off its pedal releases it, as does pointercancel.

import { inside } from './layout.js';

// pedals: { gas: element, brake: element }; state: the Input's `touch` object.
// Returns a function that lets go of every pedal: a hidden pedal never hears its pointer go up.
export function setupPedals(pedals, state, doc = document) {
  const letGo = [];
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
    // iOS starts text selection from the touch, whatever pointerdown says.
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    el.addEventListener('pointermove', e => {
      if (!held.has(e.pointerId)) return;
      if (!inside(el.getBoundingClientRect(), e.clientX, e.clientY)) release(e);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, release);
    const clear = () => { held.clear(); sync(); };
    letGo.push(clear);
    // iOS can swallow the pointerup: when no finger is left on the pedal, it is up.
    const check = e => { if (held.size && ![...e.touches].some(t => el.contains(t.target))) clear(); };
    for (const type of ['touchstart', 'touchend', 'touchcancel']) doc.addEventListener(type, check, { passive: true });
  }
  return () => letGo.forEach(clear => clear());
}

// True on touch-first devices; `onTouch` also fires after the first real touch (hybrids).
export function detectTouch(onTouch) {
  if (matchMedia('(pointer: coarse)').matches) onTouch();
  else addEventListener('touchstart', onTouch, { once: true, passive: true });
}
