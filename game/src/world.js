// Rooftop Rumble — world state, kickoff layouts, physics and AI.
// One fixed step is 1/60s. The ball rebounds off the edge boards except
// through a goal mouth; a goal is scored when the ball's centre crosses
// a goal line inside the mouth.
// Second pass: control re-picks to the nearest non-keeper outfielder
// explicitly (the old pick could leave control on the keeper), the ball
// trail uses the shared BALL_TRAIL length, and the keeper's glove
// smother reaches a little further.
// Third pass (gameplay fix, verified by simulation): fast shots now
// carry through a standing player's contact zone instead of stalling in
// front of the keeper, and the keeper only smothers the ball while
// diving — the first build could never concede a goal.
// Fourth pass (balance fix, verified by simulation): the violet AI
// teammates now contest the ball when they are closest to it and shoot
// when they carry it into range — idle-input matches were 0–13 because
// only the amber side ever chased the ball.
// Fifth pass (tackling fix, verified by simulation): a violet AI
// teammate also steps in when the ball comes within tackling range,
// because control always sits on the closest violet player, which left
// the other teammate passive while amber walked the ball in.
// Sixth pass (keeper fix, verified by simulation): keepers shadow the
// ball line more tightly and dive earlier, and the violet defender
// steps up to tackle when the ball is in the violet half — tracing one
// kickoff showed amber shooting unopposed every possession because the
// keeper reacted too late and the defender never left its cover spot.
// Seventh pass (keeper wall + control hysteresis, verified by
// simulation): a keeper's body now blocks shots — the pass-through rule
// let every central shot through the keeper, so a bot aiming dead
// centre scored 58 goals a match. Beating the keeper needs placement
// toward a corner. Control also switches only when the new player is
// clearly closer, so it stops flickering between teammates every step.
// Eighth pass (placed AI shots, verified by simulation): AI shooters
// now aim at the corner farthest from the defending keeper instead of
// the middle of the goal, so the keeper wall no longer turns AI-only
// matches into 0–0 stalemates and keeper dives actually matter.

import { BALL_R, BALL_TRAIL, BOARD, COURT, GOAL_DEPTH, GOAL_MOUTH, MATCH_SECONDS, PHYSICS, PLAYER_R, TEAMS, VIEW } from './config.js';
import { makeRng } from './rng.js';

const CX = COURT.x + COURT.w / 2;
const CY = COURT.y + COURT.h / 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makePlayer(team, role, num, x, y, skin) {
  return {
    team, role, num,
    x, y, vx: 0, vy: 0,
    home: { x, y },
    skin,
    dive: 0, // keeper dive timer, 0 = not diving
    diveDir: 0,
    stun: 0,
  };
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    phase: 'title', // title | play | goal | fulltime
    clock: MATCH_SECONDS,
    score: { violet: 0, amber: 0 },
    ball: { x: CX, y: CY, vx: 0, vy: 0, trail: [] },
    players: [],
    control: 0, // index into players: the violet outfielder you steer
    goalTimer: 0,
    scorer: null,
    shake: 0,
    flash: 0,
    particles: [],
    time: 0,
    lastTouch: 'violet',
    rng,
  };
  world.players = kickoffPlayers(world, 'violet');
  return world;
}

function kickoffPlayers(world, possessing) {
  const skins = world.rng.shuffle([0, 1, 2, 0, 1, 2]);
  const skinFor = (i) => TEAMS[i < 3 ? 'violet' : 'amber'].skin[skins[i] % 3];
  const list = [];
  // VIOLET (left, attacks right): keeper, defender, striker.
  list.push(makePlayer('violet', 'keeper', 1, COURT.x + 34, CY, skinFor(0)));
  list.push(makePlayer('violet', 'defender', 4, COURT.x + 300, CY - 90, skinFor(1)));
  list.push(makePlayer('violet', 'striker', 9, CX - 90, CY + 40, skinFor(2)));
  // AMBER (right, attacks left): keeper, defender, striker.
  list.push(makePlayer('amber', 'keeper', 1, COURT.x + COURT.w - 34, CY, skinFor(3)));
  list.push(makePlayer('amber', 'defender', 5, COURT.x + COURT.w - 300, CY + 90, skinFor(4)));
  list.push(makePlayer('amber', 'striker', 10, CX + 90, CY - 40, skinFor(5)));
  void possessing;
  return list;
}

export function resetKickoff(world, concedingTeam) {
  world.players = kickoffPlayers(world, concedingTeam);
  world.ball.x = CX;
  world.ball.y = CY;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.trail = [];
  world.phase = 'play';
  world.goalTimer = 0;
  world.scorer = null;
  world.control = 0;
}

function clampToCourt(p, r) {
  p.x = Math.max(COURT.x + r, Math.min(COURT.x + COURT.w - r, p.x));
  p.y = Math.max(COURT.y + r, Math.min(COURT.y + COURT.h - r, p.y));
}

function nearestPlayer(world, team, x, y, role) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team) continue;
    if (role && p.role !== role) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function nearestOutfielder(world, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team || p.role === 'keeper') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function steer(p, tx, ty, maxSpeed, accel) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    p.vx += (dx / d) * accel;
    p.vy += (dy / d) * accel;
  }
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > maxSpeed) {
    p.vx = (p.vx / sp) * maxSpeed;
    p.vy = (p.vy / sp) * maxSpeed;
  }
}

function keeperLogic(world, p, dt) {
  const goalX = p.team === 'violet' ? COURT.x + 26 : COURT.x + COURT.w - 26;
  const ball = world.ball;
  const incoming = (p.team === 'violet' ? ball.vx < -2 : ball.vx > 2)
    && Math.abs(ball.x - goalX) < 320;
  if (p.dive > 0) {
    p.dive -= dt;
    p.vy = p.diveDir * 5.2;
  } else if (incoming && Math.abs(ball.y - p.y) > 14) {
    p.dive = 0.42;
    p.diveDir = ball.y > p.y ? 1 : -1;
    p.vy = p.diveDir * 5.2;
  } else {
    const targetY = CY + (ball.y - CY) * 0.8;
    steer(p, goalX, targetY, PHYSICS.keeperMaxSpeed, 0.55);
  }
  p.x += p.vx * 0.4;
  p.y += p.vy;
  p.vx *= 0.8;
  p.vy *= 0.86;
  p.y = Math.max(COURT.y + PLAYER_R, Math.min(COURT.y + COURT.h - PLAYER_R, p.y));
  p.x = Math.max(COURT.x + 10, Math.min(COURT.x + COURT.w - 10, p.x));
}

function shootAtGoal(world, p, foeGoalX) {
  // Aim at the corner farthest from the defending keeper: central shots
  // are saved by the keeper's body, placed shots are not.
  const defending = p.team === 'violet' ? 'amber' : 'violet';
  const keeper = world.players.find((q) => q.team === defending && q.role === 'keeper');
  const corner = keeper && keeper.y > CY ? CY - 62 : CY + 62;
  shootBall(world, p, foeGoalX, corner, PHYSICS.shootSpeed * 0.95);
}

function outfieldAI(world, p, dt) {
  const ball = world.ball;
  const team = TEAMS[p.team];
  const ownGoalX = p.team === 'violet' ? COURT.x : COURT.x + COURT.w;
  const foeGoalX = p.team === 'violet' ? COURT.x + COURT.w : COURT.x;
  const hasBall = dist(p.x, p.y, ball.x, ball.y) < PHYSICS.kickDist + 6;
  const closest = nearestOutfielder(world, p.team, ball.x, ball.y) === p;
  const inRange = dist(p.x, p.y, ball.x, ball.y) < 240;
  const chase = nearestPlayer(world, p.team, ball.x, ball.y, 'striker') === p
    || nearestPlayer(world, p.team, ball.x, ball.y, 'defender') === p;
  // A defender steps up when the ball is in its own half.
  const stepUp = p.role === 'defender'
    && ((p.team === 'violet' && ball.x < CX + 100) || (p.team === 'amber' && ball.x > CX - 100));

  if (hasBall) {
    // Whoever carries the ball dribbles at the foe goal and shoots close.
    steer(p, foeGoalX, CY, PHYSICS.playerMaxSpeed, PHYSICS.playerAccel);
    if (Math.abs(ball.x - foeGoalX) < 240 && Math.abs(ball.y - CY) < 90) {
      shootAtGoal(world, p, foeGoalX);
    }
  } else if (p.team === 'amber' ? (chase || stepUp) : (closest || inRange || stepUp)) {
    // Closest outfielder contests the loose ball; a nearby teammate
    // also steps in, and defenders step up in their own half.
    steer(p, ball.x, ball.y, PHYSICS.playerMaxSpeed, PHYSICS.playerAccel);
  } else if (p.team === 'violet') {
    // Violet support: striker offers a run, defender covers the goal.
    if (p.role === 'striker') {
      const tx = ball.x + team.attacks * 130;
      const ty = ball.y + (ball.y < CY ? 70 : -70);
      steer(p, tx, ty, PHYSICS.playerMaxSpeed * 0.9, 0.4);
    } else {
      const hx = ownGoalX + 240 + (ball.x - ownGoalX) * 0.18;
      steer(p, hx, ball.y * 0.5 + CY * 0.5, PHYSICS.playerMaxSpeed * 0.8, 0.35);
    }
  } else {
    // Amber support holds a shifted home spot between ball and goal.
    const t = 0.35;
    const hx = p.home.x + (ball.x - p.home.x) * t * 0.4;
    const hy = p.home.y + (ball.y - p.home.y) * t;
    steer(p, hx, hy, PHYSICS.playerMaxSpeed * 0.8, 0.35);
  }
  p.x += p.vx;
  p.y += p.vy;
  p.vx *= PHYSICS.playerFriction;
  p.vy *= PHYSICS.playerFriction;
  clampToCourt(p, PLAYER_R);
  void dt;
}

function shootBall(world, p, tx, ty, speed) {
  const dx = tx - world.ball.x;
  const dy = ty - world.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  world.ball.vx = (dx / d) * speed;
  world.ball.vy = (dy / d) * speed;
  world.lastTouch = p.team;
  burst(world, world.ball.x, world.ball.y, p.team, 6);
}

function burst(world, x, y, team, n) {
  for (let i = 0; i < n; i++) {
    const a = world.rng.next() * Math.PI * 2;
    const sp = 1 + world.rng.next() * 2.4;
    world.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 0.6,
      life: 0.45 + world.rng.next() * 0.3,
      team,
    });
  }
}

export function stepWorld(world, input, dt) {
  world.time += dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 3);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - dt * 2.2);
  for (const pt of world.particles) {
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.08;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);

  if (world.phase === 'goal') {
    world.goalTimer -= dt;
    if (world.goalTimer <= 0) {
      if (world.clock <= 0) {
        world.phase = 'fulltime';
      } else {
        resetKickoff(world, world.scorer === 'violet' ? 'amber' : 'violet');
      }
    }
    return;
  }
  if (world.phase !== 'play') return;

  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = 'fulltime';
    return;
  }

  // --- controlled violet outfielder ---
  const controlled = world.players[world.control];
  if (controlled && controlled.role !== 'keeper') {
    let mx = 0;
    let my = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (input.up) my -= 1;
    if (input.down) my += 1;
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      controlled.vx += (mx / len) * PHYSICS.playerAccel;
      controlled.vy += (my / len) * PHYSICS.playerAccel;
    }
    const sp = Math.hypot(controlled.vx, controlled.vy);
    if (sp > PHYSICS.playerMaxSpeed) {
      controlled.vx = (controlled.vx / sp) * PHYSICS.playerMaxSpeed;
      controlled.vy = (controlled.vy / sp) * PHYSICS.playerMaxSpeed;
    }
    controlled.x += controlled.vx;
    controlled.y += controlled.vy;
    controlled.vx *= PHYSICS.playerFriction;
    controlled.vy *= PHYSICS.playerFriction;
    clampToCourt(controlled, PLAYER_R);

    const ball = world.ball;
    const near = dist(controlled.x, controlled.y, ball.x, ball.y) < PHYSICS.kickDist + 8;
    if (input.shoot && near) {
      shootBall(world, controlled, input.aimX, input.aimY, PHYSICS.shootSpeed);
      world.shake = 0.5;
    } else if (input.pass && near) {
      const mate = world.players.find((p) => p.team === 'violet' && p !== controlled && p.role !== 'keeper');
      if (mate) shootBall(world, controlled, mate.x, mate.y, PHYSICS.passSpeed);
    }
  }

  // --- everyone else runs AI; re-pick control only when the new player
  // is clearly closer, so control stops flickering every step ---
  for (const p of world.players) {
    if (p === controlled) continue;
    if (p.role === 'keeper') keeperLogic(world, p, dt);
    else outfieldAI(world, p, dt);
  }
  const ball = world.ball;
  const closest = nearestOutfielder(world, 'violet', ball.x, ball.y);
  if (closest && closest !== controlled) {
    const curD = controlled && controlled.role !== 'keeper'
      ? dist(controlled.x, controlled.y, ball.x, ball.y)
      : Infinity;
    const newD = dist(closest.x, closest.y, ball.x, ball.y);
    if (newD + 24 < curD) {
      world.control = world.players.indexOf(closest);
    }
  }

  // --- ball physics: friction, boards, goal mouths ---
  ball.trail.unshift({ x: ball.x, y: ball.y });
  if (ball.trail.length > BALL_TRAIL) ball.trail.pop();
  ball.x += ball.vx;
  ball.y += ball.vy;
  ball.vx *= PHYSICS.ballFriction;
  ball.vy *= PHYSICS.ballFriction;
  const bsp = Math.hypot(ball.vx, ball.vy);
  if (bsp > PHYSICS.ballMaxSpeed) {
    ball.vx = (ball.vx / bsp) * PHYSICS.ballMaxSpeed;
    ball.vy = (ball.vy / bsp) * PHYSICS.ballMaxSpeed;
  }

  const top = COURT.y + BALL_R;
  const bottom = COURT.y + COURT.h - BALL_R;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.82;
  }
  if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.82;
  }

  const mouthTop = CY - GOAL_MOUTH / 2;
  const mouthBottom = CY + GOAL_MOUTH / 2;
  const inMouth = ball.y > mouthTop && ball.y < mouthBottom;
  const leftLine = COURT.x - GOAL_DEPTH;
  const rightLine = COURT.x + COURT.w + GOAL_DEPTH;
  if (inMouth) {
    if (ball.x < COURT.x + BALL_R * 0.4 && ball.vx < 0) {
      scoreGoal(world, 'amber');
      return;
    }
    if (ball.x > COURT.x + COURT.w - BALL_R * 0.4 && ball.vx > 0) {
      scoreGoal(world, 'violet');
      return;
    }
  } else {
    if (ball.x < COURT.x + BALL_R) {
      ball.x = COURT.x + BALL_R;
      ball.vx = Math.abs(ball.vx) * 0.82;
    }
    if (ball.x > COURT.x + COURT.w - BALL_R) {
      ball.x = COURT.x + COURT.w - BALL_R;
      ball.vx = -Math.abs(ball.vx) * 0.82;
    }
  }
  ball.x = Math.max(leftLine, Math.min(rightLine, ball.x));

  // --- player / ball contact ---
  for (const p of world.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    const minD = PLAYER_R + BALL_R - 2;
    if (d >= minD || d <= 0.01) {
      if (p.stun > 0) p.stun -= dt;
      continue;
    }
    const nx = (ball.x - p.x) / d;
    const ny = (ball.y - p.y) / d;
    ball.x = p.x + nx * minD;
    ball.y = p.y + ny * minD;
    if (p.role === 'keeper') {
      // The keeper's body is a wall: reflect an approaching ball so
      // central shots are saved and only placed shots beat the keeper.
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= 1.5 * vn * nx;
        ball.vy -= 1.5 * vn * ny;
        ball.vx *= 0.7;
        ball.vy *= 0.7;
      }
      if (p.stun <= 0) world.lastTouch = p.team;
    } else {
      // Outfielders: slow balls dribble off a player, fast shots carry
      // through a standing body instead of stalling on it.
      const cur = Math.hypot(ball.vx, ball.vy);
      if (cur <= 5) {
        const push = Math.hypot(p.vx, p.vy) * 0.9 + 0.6;
        ball.vx += nx * push;
        ball.vy += ny * push;
        if (p.stun <= 0) world.lastTouch = p.team;
      }
    }
    if (p.stun > 0) p.stun -= dt;
  }

  // Keeper glove: only a diving keeper smothers the ball, and only
  // partly — a well-placed shot still beats the dive.
  for (const p of world.players) {
    if (p.role !== 'keeper' || p.dive <= 0) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < 30 && bsp < 9) {
      ball.vx *= 0.6;
      ball.vy *= 0.6;
    }
  }
}

function scoreGoal(world, team) {
  world.score[team] += 1;
  world.scorer = team;
  world.phase = 'goal';
  world.goalTimer = 1.6;
  world.flash = 1;
  world.shake = 1;
  burst(world, world.ball.x, world.ball.y, team, 26);
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function matchResult(world) {
  if (world.score.violet > world.score.amber) return 'VIOLET WINS';
  if (world.score.amber > world.score.violet) return 'AMBER WINS';
  return 'DRAW';
}

export { COURT as COURT_RECT, VIEW as VIEW_SIZE, BOARD as BOARD_PX };
