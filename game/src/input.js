// Keyboard and mouse state for the human player. The Input class only
// records; main.js reads intents from it each step. Keys: WASD or the arrow
// keys move, Shift sprints, J / Z passes (and tackles when defending),
// K / X shoots (hold to charge, release to fire), C switches player,
// Enter confirms, P pauses, M mutes. The mouse aims passes into space with a
// click, and clicks the menu buttons.

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressedEdges = new Set();
    this.mouse = { x: 0, y: 0, inside: false };
    this.clicks = []; // logical-coordinate clicks since the last drain
    this.shootHeldAt = null; // performance.now() when the shoot key went down
    this.shootReleased = null; // charge 0..1 of a released shot, once

    window.addEventListener('keydown', (event) => {
      if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
      if (!event.repeat) {
        this.pressedEdges.add(event.code);
        if ((event.code === 'KeyK' || event.code === 'KeyX' || event.code === 'Space') && this.shootHeldAt === null) {
          this.shootHeldAt = performance.now();
        }
      }
      this.held.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
      if (event.code === 'KeyK' || event.code === 'KeyX' || event.code === 'Space') {
        if (this.shootHeldAt !== null && !this.shootStillHeld()) {
          this.shootReleased = Math.min(1, (performance.now() - this.shootHeldAt) / 650);
          this.shootHeldAt = null;
        }
      }
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.shootHeldAt = null;
    });
    canvas.addEventListener('pointermove', (event) => {
      const p = this.toLogical(event);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.inside = true;
    });
    canvas.addEventListener('pointerdown', (event) => {
      const p = this.toLogical(event);
      this.clicks.push({ x: p.x, y: p.y });
    });
    canvas.addEventListener('pointerleave', () => {
      this.mouse.inside = false;
    });
  }

  shootStillHeld() {
    return this.held.has('KeyK') || this.held.has('KeyX') || this.held.has('Space');
  }

  /** Convert a pointer event to the game's 1280x720 logical coordinates. */
  toLogical(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  /** Movement axis from the held keys: each component in -1..1, normalised. */
  axis() {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const dir = MOVE_KEYS[code];
      if (dir === 'up') y -= 1;
      else if (dir === 'down') y += 1;
      else if (dir === 'left') x -= 1;
      else if (dir === 'right') x += 1;
    }
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  get sprint() {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight');
  }

  /** Current shot charge 0..1 while the shoot key is held, else 0. */
  get shootCharge() {
    if (this.shootHeldAt === null) return 0;
    return Math.min(1, (performance.now() - this.shootHeldAt) / 650);
  }

  /** True once for each fresh press of any of the given key codes. */
  pressed(...codes) {
    return codes.some((code) => this.pressedEdges.has(code));
  }

  /** Take (and clear) the shot released since the last call, or null. */
  takeShootRelease() {
    const value = this.shootReleased;
    this.shootReleased = null;
    return value;
  }

  /** Take (and clear) the queued clicks. */
  drainClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }

  /** Clear per-step edge state; call once per rendered frame. */
  endFrame() {
    this.pressedEdges.clear();
  }
}
