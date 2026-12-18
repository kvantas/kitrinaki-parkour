// Keyboard + touch state. gas / brake are held keys or held pedals (`touch`, set by ui/touch.js); pressed() reports one-shot keys.

const GAS = new Set(['ArrowRight', 'KeyD']);
const BRAKE = new Set(['ArrowLeft', 'KeyA']);

export class Input {
  constructor(target = window) {
    this.down = new Set();
    this.queue = [];
    this.touch = { gas: false, brake: false };
    target.addEventListener('keydown', e => {
      if (GAS.has(e.code) || BRAKE.has(e.code) || e.code === 'Space' || e.code === 'F3') e.preventDefault();
      if (!e.repeat) this.queue.push(e.code);
      this.down.add(e.code);
    });
    target.addEventListener('keyup', e => this.down.delete(e.code));
    target.addEventListener('blur', () => { this.down.clear(); this.touch.gas = this.touch.brake = false; });
  }

  get gas() { return this.touch.gas || [...GAS].some(k => this.down.has(k)); }
  get brake() { return this.touch.brake || [...BRAKE].some(k => this.down.has(k)); }

  // Key codes pressed since the last call.
  pressed() {
    const q = this.queue;
    this.queue = [];
    return q;
  }
}
