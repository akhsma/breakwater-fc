// Keyboard and mouse, read once a frame. Movement is WASD or the arrow keys; Space shoots,
// Shift sprints, X passes to the best teammate, and a mouse click passes toward the click.
// P pauses, R restarts after full time, Enter or Space starts from the title screen.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PASS_KEY = 8;
export const ACTION_RESTART = 16;

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  /** The last click in canvas (CSS) pixels, or null; consumed by the game loop. */
  let click = null;
  /** The mouse position in canvas (CSS) pixels, for the pass-direction hint. */
  const pointer = { x: 0, y: 0, inside: false };

  function isGameKey(code) {
    return code in MOVE_KEYS || code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight'
      || code === 'KeyX' || code === 'KeyP' || code === 'KeyR' || code === 'Enter';
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (isGameKey(event.code)) event.preventDefault();
      return;
    }
    if (!isGameKey(event.code)) return;
    event.preventDefault();
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM | ACTION_SHOOT;
    if (event.code === 'KeyX') actions |= ACTION_PASS_KEY;
    if (event.code === 'KeyP') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.inside = true;
  });
  canvas.addEventListener('pointerleave', () => { pointer.inside = false; });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  });

  return {
    /** Normalised movement vector from the held keys, or {x:0,y:0}. */
    move() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    /** Actions pressed since the last call, as a bitmask; clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click, or null; clears it. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    pointer,
  };
}
