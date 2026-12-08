// Rooftop Rumble — keyboard + mouse input.
// Movement is held state; shoot / pass / start are edge-triggered so a
// held key does not fire every frame. Mouse aim is in canvas pixels.
// Second pass: losing window focus now clears held keys, so a player who
// tabs away never comes back running in one direction.

const KEYS = new Set();

export const mouse = { x: 640, y: 360, down: false, clicked: false };

const pressed = { shoot: false, pass: false, start: false };

function keyDown(e) {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  KEYS.add(e.key.toLowerCase());
  if (e.key === ' ') pressed.shoot = true;
  if (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'e') pressed.pass = true;
  if (e.key === 'Enter') pressed.start = true;
}

function keyUp(e) {
  KEYS.delete(e.key.toLowerCase());
}

export function attachInput(canvas) {
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', () => {
    KEYS.clear();
    mouse.down = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      mouse.down = true;
      pressed.shoot = true;
    }
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** Snapshot for one frame; edges are consumed on read. */
export function pollInput() {
  const snap = {
    left: KEYS.has('a') || KEYS.has('arrowleft'),
    right: KEYS.has('d') || KEYS.has('arrowright'),
    up: KEYS.has('w') || KEYS.has('arrowup'),
    down: KEYS.has('s') || KEYS.has('arrowdown'),
    shoot: pressed.shoot,
    pass: pressed.pass,
    start: pressed.start,
    aimX: mouse.x,
    aimY: mouse.y,
  };
  pressed.shoot = false;
  pressed.pass = false;
  pressed.start = false;
  return snap;
}
