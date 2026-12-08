// Rooftop Rumble — staged scenes for screenshots.
// ?shot=start|play|action|end&seed=N renders one frozen, deterministic
// frame of the game's own code: the same world step and render path the
// live game uses, with entities placed from the seeded RNG.
// Second pass: the cover scene parks the ball clear of the KICK OFF
// button, and the action scene gives the shot a clean lane so the ball,
// the diving keeper and the trail never overlap a defender.

import { COURT, MATCH_SECONDS } from './config.js';
import { createWorld, resetKickoff } from './world.js';

const CX = COURT.x + COURT.w / 2;
const CY = COURT.y + COURT.h / 2;

function place(world, team, role, x, y) {
  const p = world.players.find((q) => q.team === team && q.role === role);
  if (p) {
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
  }
  return p;
}

export function stageShot(name, seed) {
  const world = createWorld(seed);
  const rng = world.rng;

  if (name === 'start') {
    world.phase = 'title';
    world.time = 0.6;
    // Park the ball where the veil leaves it visible, off the button.
    world.ball.x = CX + 250;
    world.ball.y = CY + 130;
    return world;
  }

  if (name === 'play') {
    world.phase = 'play';
    world.clock = 62;
    world.score = { violet: 1, amber: 0 };
    world.time = 28;
    // Violet striker dribbling down the right wing, amber defender closing.
    place(world, 'violet', 'striker', CX + 120, CY - 110);
    place(world, 'violet', 'defender', CX - 160, CY + 60);
    place(world, 'violet', 'keeper', COURT.x + 34, CY + 20);
    place(world, 'amber', 'defender', CX + 250, CY - 60);
    place(world, 'amber', 'striker', CX - 40, CY + 130);
    place(world, 'amber', 'keeper', COURT.x + COURT.w - 34, CY - 10);
    world.ball.x = CX + 150;
    world.ball.y = CY - 92;
    world.ball.vx = 2.2;
    world.ball.vy = 0.6;
    world.ball.trail = [
      { x: CX + 138, y: CY - 96 },
      { x: CX + 126, y: CY - 100 },
      { x: CX + 114, y: CY - 104 },
    ];
    world.control = world.players.findIndex((p) => p.team === 'violet' && p.role === 'striker');
    return world;
  }

  if (name === 'action') {
    world.phase = 'play';
    world.clock = 24;
    world.score = { violet: 1, amber: 1 };
    world.time = 66;
    // Power shot flying at the amber goal down a clean lane: the defender
    // is held wider, the keeper dives, the trail stays clear of bodies.
    place(world, 'violet', 'striker', CX + 180, CY + 60);
    place(world, 'violet', 'defender', CX + 40, CY - 130);
    place(world, 'violet', 'keeper', COURT.x + 34, CY);
    place(world, 'amber', 'defender', CX + 330, CY - 110);
    place(world, 'amber', 'striker', CX - 120, CY + 90);
    const keeper = place(world, 'amber', 'keeper', COURT.x + COURT.w - 40, CY + 8);
    keeper.dive = 0.3;
    keeper.diveDir = -1;
    keeper.vy = -5;
    world.ball.x = COURT.x + COURT.w - 215;
    world.ball.y = CY - 22;
    world.ball.vx = 9.5;
    world.ball.vy = -1.2;
    world.ball.trail = [];
    for (let i = 1; i <= 7; i++) {
      world.ball.trail.push({
        x: world.ball.x - i * 18 + rng.range(-2, 2),
        y: world.ball.y + i * 2.4 + rng.range(-2, 2),
      });
    }
    world.particles = [];
    for (let i = 0; i < 10; i++) {
      world.particles.push({
        x: world.ball.x - rng.range(4, 40),
        y: world.ball.y + rng.range(-14, 14),
        vx: 0, vy: 0,
        life: 0.5,
        team: 'violet',
      });
    }
    world.control = world.players.findIndex((p) => p.team === 'violet' && p.role === 'striker');
    return world;
  }

  if (name === 'end') {
    world.phase = 'fulltime';
    world.clock = 0;
    world.score = { violet: 2, amber: 1 };
    world.time = MATCH_SECONDS;
    place(world, 'violet', 'striker', CX - 60, CY - 60);
    place(world, 'violet', 'defender', CX - 220, CY + 80);
    place(world, 'violet', 'keeper', COURT.x + 34, CY);
    place(world, 'amber', 'defender', CX + 200, CY + 60);
    place(world, 'amber', 'striker', CX + 80, CY + 120);
    place(world, 'amber', 'keeper', COURT.x + COURT.w - 34, CY);
    world.ball.x = CX + 30;
    world.ball.y = CY + 30;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.trail = [];
    return world;
  }

  // Unknown shot name: fall back to the title scene.
  world.phase = 'title';
  return world;
}

export function parseShot(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
  return { name: shot, seed };
}

export { resetKickoff };
