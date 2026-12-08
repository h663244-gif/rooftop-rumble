// Rooftop Rumble — boot, main loop and shot mode.
// Live play runs at fixed 1/60s steps. With ?shot= in the URL the game
// renders one staged frame and holds it, so screenshots are exact.
// Second pass: dropped a dead mouse flag and an unused import, and the
// click handler is the single place that restarts a finished game.

import { VIEW } from './config.js';
import { attachInput, pollInput } from './input.js';
import { render } from './render.js';
import { parseShot, stageShot } from './shots.js';
import { createWorld, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

canvas.width = VIEW.w;
canvas.height = VIEW.h;
attachInput(canvas);

const shot = parseShot(window.location.search);
let world;

if (shot) {
  world = stageShot(shot.name, shot.seed);
  render(ctx, world);
  statusEl.textContent = `Rooftop Rumble screenshot scene: ${shot.name}.`;
} else {
  world = createWorld(Date.now() % 2147483647);
  const STEP = 1 / 60;
  let acc = 0;
  let last = performance.now();
  let announced = '';

  function restart() {
    world = createWorld(Date.now() % 2147483647);
    world.phase = 'play';
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    const input = pollInput();

    if (world.phase === 'title' || world.phase === 'fulltime') {
      if (input.start) restart();
      // Title screen still breathes: advance the clock only for sway.
      world.time += elapsed;
      render(ctx, world);
      return;
    }

    acc += elapsed;
    while (acc >= STEP) {
      stepWorld(world, input, STEP);
      acc -= STEP;
      // Edges only fire on the first consumed step.
      input.shoot = false;
      input.pass = false;
      input.start = false;
    }
    render(ctx, world);

    const line = world.phase === 'play'
      ? `Rooftop Rumble: Violet ${world.score.violet}, Amber ${world.score.amber}.`
      : `Rooftop Rumble: ${world.phase}.`;
    if (line !== announced) {
      announced = line;
      statusEl.textContent = line;
    }
  }

  canvas.addEventListener('click', () => {
    if (world.phase === 'title' || world.phase === 'fulltime') restart();
  });
  requestAnimationFrame(frame);
}
