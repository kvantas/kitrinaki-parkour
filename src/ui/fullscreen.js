// Fullscreen API with the webkit prefixes. Everything is a no-op where it is unsupported (iPhone Safari).

const el = () => document.documentElement;
const current = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;

export const supported = () => typeof document !== 'undefined' && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
// iPhone Safari has no Fullscreen API; there the game fills the screen only when opened from the home screen.
export const needsHomeScreen = () => !supported() && 'standalone' in navigator && !navigator.standalone;
export const HOME_SCREEN_TIP = 'Για πλήρη οθόνη στο Safari: Κοινοποίηση → Προσθήκη στην οθόνη Αφετηρίας';
export const active = () => !!current();

export function toggle() {
  if (!supported()) return;
  try {
    if (current()) {
      (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
      screen.orientation?.unlock?.();
      return;
    }
    const e = el(), req = e.requestFullscreen ?? e.webkitRequestFullscreen;
    const p = req.call(e);
    // Phones: lock to landscape once fullscreen; refusals are fine.
    Promise.resolve(p).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  } catch { /* not allowed right now */ }
}

// Calls fn after every enter/exit (also when the user leaves with Esc).
export function onChange(fn) {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
}
