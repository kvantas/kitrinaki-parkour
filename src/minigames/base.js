// What every mini-game offers the game loop (main.js) and the renderer:
//   run            the Run being played (can be replaced, e.g. the stunt respawn)
//   step(gas, brake)  one fixed physics step plus the game's own rules
//   hud            { time: seconds | null, info: string, big: string }
//   done           true when the results panel should open
//   finish(save)   pays the player and updates records once →
//                  { title, lines: [string], earned, record }
//   kind, popups, ghost, music  (optional) for drawing and sound
// Rules stay free of DOM and randomness, so they can be tested headless.

import { Run, STEP } from '../game/run.js';

export class MiniGame {
  constructor(kind, trackDef, spec, opts) {
    this.kind = kind;
    this.trackDef = trackDef;
    this.spec = spec;
    this.run = new Run(trackDef, spec, opts);
    this.popups = []; // { text, coins } shown over the game; none unless a game sets them
    this.ghost = null;
  }

  step(gas, brake) {
    this.run.setInput(gas, brake);
    this.run.fixedUpdate(STEP);
    this.tick();
  }

  tick() {}
}
