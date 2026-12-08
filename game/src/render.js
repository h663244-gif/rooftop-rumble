// Rooftop Rumble — canvas rendering.
// Dusk skyline, string lights, rooftop court with rebound boards, goals
// with nets, players, ball, HUD scoreboard and phase overlays. All art is
// drawn code; there are no image assets.
// Second pass: the clock pill uses plain text (the stopwatch glyph had no
// font in headless renders), diving keepers stretch sideways instead of
// tilting, and the ball gets a soft glow so it reads at a glance.

import { BOARD, BALL_R, COLORS, COURT, GOAL_DEPTH, GOAL_MOUTH, PLAYER_R, TEAMS, VIEW, SKYLINE_SEED } from './config.js';
import { makeRng } from './rng.js';
import { formatClock, matchResult } from './world.js';

const CX = COURT.x + COURT.w / 2;
const CY = COURT.y + COURT.h / 2;

// --- deterministic skyline, built once ---
function buildSkyline() {
  const rng = makeRng(SKYLINE_SEED);
  const buildings = [];
  let x = -20;
  while (x < VIEW.w + 20) {
    const w = rng.range(56, 120);
    const h = rng.range(60, 150);
    const windows = [];
    const cols = Math.floor(w / 18);
    const rows = Math.floor(h / 22);
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (rng.chance(0.42)) {
          windows.push({ dx: 8 + c * 18, dy: 10 + r * 22, warm: rng.chance(0.7) });
        }
      }
    }
    buildings.push({ x, w, h, windows, near: rng.chance(0.5) });
    x += w + rng.range(4, 26);
  }
  return buildings;
}

const SKYLINE = buildSkyline();

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, COURT.y + 20);
  g.addColorStop(0, COLORS.skyTop);
  g.addColorStop(0.55, COLORS.skyMid);
  g.addColorStop(0.85, COLORS.skyLow);
  g.addColorStop(1, COLORS.horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, COURT.y + 24);

  // Early stars.
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  const starRng = makeRng(7);
  for (let i = 0; i < 40; i++) {
    const sx = starRng.range(0, VIEW.w);
    const sy = starRng.range(0, 70);
    ctx.globalAlpha = 0.25 + starRng.next() * 0.5;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Far, then near buildings.
  for (const layer of [false, true]) {
    for (const b of SKYLINE) {
      if (b.near !== layer) continue;
      const base = COURT.y + 20;
      ctx.fillStyle = layer ? COLORS.buildingNear : COLORS.buildingFar;
      ctx.fillRect(b.x, base - b.h, b.w, b.h);
      if (b.x + b.w > 0 && b.x < VIEW.w) {
        // Rooftop aerials on some buildings.
        if (b.w > 80) {
          ctx.fillRect(b.x + b.w / 2 - 1, base - b.h - 16, 2, 16);
          ctx.fillStyle = '#f87171';
          ctx.beginPath();
          ctx.arc(b.x + b.w / 2, base - b.h - 17, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = layer ? COLORS.buildingNear : COLORS.buildingFar;
        }
        for (const win of b.windows) {
          ctx.fillStyle = win.warm ? COLORS.windowLit : COLORS.windowDim;
          ctx.globalAlpha = win.warm ? 0.9 : 0.6;
          ctx.fillRect(b.x + win.dx, base - b.h + win.dy, 8, 11);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  // String lights sagging between the rooftops, gently swaying.
  const sway = Math.sin(time * 0.7) * 3;
  for (const span of [
    { x0: 60, x1: 470, y: 34, sag: 26 },
    { x0: 430, x1: 850, y: 20, sag: 34 },
    { x0: 810, x1: 1220, y: 34, sag: 26 },
  ]) {
    ctx.strokeStyle = 'rgba(20,12,40,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(span.x0, span.y);
    ctx.quadraticCurveTo((span.x0 + span.x1) / 2, span.y + span.sag * 2 + sway, span.x1, span.y);
    ctx.stroke();
    const bulbs = 9;
    for (let i = 1; i < bulbs; i++) {
      const t = i / bulbs;
      const bx = span.x0 + (span.x1 - span.x0) * t;
      const by = span.y + span.sag * 2 * 2 * t * (1 - t) + sway * t * (1 - t) * 2;
      const warm = i % 2 === 0;
      ctx.fillStyle = warm ? COLORS.lightWarm : COLORS.lightCool;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(bx, by + 4, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(bx, by + 4, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCourt(ctx) {
  // Rooftop slab under the court.
  ctx.fillStyle = COLORS.parapet;
  rr(ctx, COURT.x - BOARD - 34, COURT.y - BOARD - 8, COURT.w + (BOARD + 34) * 2, COURT.h + (BOARD + 8) * 2 + 26, 18);
  ctx.fill();
  ctx.fillStyle = COLORS.parapetTop;
  ctx.fillRect(COURT.x - BOARD - 34, COURT.y - BOARD - 8, COURT.w + (BOARD + 34) * 2, 8);

  // Court surface with alternating mow stripes.
  ctx.save();
  ctx.beginPath();
  ctx.rect(COURT.x, COURT.y, COURT.w, COURT.h);
  ctx.clip();
  ctx.fillStyle = COLORS.court;
  ctx.fillRect(COURT.x, COURT.y, COURT.w, COURT.h);
  ctx.fillStyle = COLORS.courtLight;
  const stripes = 10;
  for (let i = 0; i < stripes; i += 2) {
    ctx.fillRect(COURT.x + (COURT.w / stripes) * i, COURT.y, COURT.w / stripes, COURT.h);
  }
  // Faint scuff marks for a played-on rooftop court.
  const scuff = makeRng(99);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 14; i++) {
    const x = scuff.range(COURT.x, COURT.x + COURT.w);
    const y = scuff.range(COURT.y, COURT.y + COURT.h);
    ctx.beginPath();
    ctx.arc(x, y, scuff.range(18, 60), scuff.range(0, 3), scuff.range(3, 6));
    ctx.stroke();
  }

  // Markings.
  ctx.strokeStyle = COLORS.courtLine;
  ctx.lineWidth = 3;
  ctx.strokeRect(COURT.x + 2, COURT.y + 2, COURT.w - 4, COURT.h - 4);
  ctx.beginPath();
  ctx.moveTo(CX, COURT.y);
  ctx.lineTo(CX, COURT.y + COURT.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CX, CY, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.courtLine;
  ctx.beginPath();
  ctx.arc(CX, CY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes.
  const boxW = 150;
  const boxH = 220;
  ctx.strokeRect(COURT.x, CY - boxH / 2, boxW, boxH);
  ctx.strokeRect(COURT.x + COURT.w - boxW, CY - boxH / 2, boxW, boxH);
  ctx.beginPath();
  ctx.arc(COURT.x + boxW, CY, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(COURT.x + COURT.w - boxW, CY, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Rebound boards: wooden rails with posts, gaps at the goal mouths.
  const mouthTop = CY - GOAL_MOUTH / 2;
  const mouthBottom = CY + GOAL_MOUTH / 2;
  ctx.fillStyle = COLORS.board;
  ctx.fillRect(COURT.x - BOARD, COURT.y - BOARD, COURT.w + BOARD * 2, BOARD); // top
  ctx.fillRect(COURT.x - BOARD, COURT.y + COURT.h, COURT.w + BOARD * 2, BOARD); // bottom
  ctx.fillRect(COURT.x - BOARD, COURT.y, BOARD, mouthTop - COURT.y); // left upper
  ctx.fillRect(COURT.x - BOARD, mouthBottom, BOARD, COURT.y + COURT.h - mouthBottom); // left lower
  ctx.fillRect(COURT.x + COURT.w, COURT.y, BOARD, mouthTop - COURT.y); // right upper
  ctx.fillRect(COURT.x + COURT.w, mouthBottom, BOARD, COURT.y + COURT.h - mouthBottom); // right lower
  ctx.fillStyle = COLORS.boardEdge;
  ctx.fillRect(COURT.x - BOARD, COURT.y - BOARD, COURT.w + BOARD * 2, 3);
  ctx.fillRect(COURT.x - BOARD, COURT.y + COURT.h + BOARD - 3, COURT.w + BOARD * 2, 3);
  // Board bolts.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = COURT.x - BOARD + 7; x < COURT.x + COURT.w + BOARD; x += 46) {
    ctx.fillRect(x, COURT.y - BOARD + 5, 4, 4);
    ctx.fillRect(x, COURT.y + COURT.h + BOARD - 9, 4, 4);
  }

  // Goals with nets behind each goal line.
  for (const side of [-1, 1]) {
    const gx = side < 0 ? COURT.x - GOAL_DEPTH : COURT.x + COURT.w;
    const gw = GOAL_DEPTH;
    const gy = mouthTop;
    const gh = GOAL_MOUTH;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(Math.min(gx, gx + gw), gy, gw, gh);
    ctx.strokeStyle = COLORS.net;
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const nx = Math.min(gx, gx + gw) + (gw / 5) * i;
      ctx.beginPath();
      ctx.moveTo(nx, gy);
      ctx.lineTo(nx, gy + gh);
      ctx.stroke();
    }
    for (let j = 1; j < 7; j++) {
      const ny = gy + (gh / 7) * j;
      ctx.beginPath();
      ctx.moveTo(Math.min(gx, gx + gw), ny);
      ctx.lineTo(Math.min(gx, gx + gw) + gw, ny);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(side < 0 ? COURT.x - 4 : COURT.x + COURT.w - 2, mouthTop - 3, 6, 8);
    ctx.fillRect(side < 0 ? COURT.x - 4 : COURT.x + COURT.w - 2, mouthBottom - 5, 6, 8);
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  // Soft glow so the ball reads against the dark court at a glance.
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, b.y, BALL_R + 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Trail for fast shots.
  for (let i = b.trail.length - 1; i >= 0; i--) {
    const t = b.trail[i];
    ctx.globalAlpha = 0.08 * (b.trail.length - i);
    ctx.fillStyle = COLORS.ball;
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_R - 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x + 3, b.y + BALL_R + 5, BALL_R, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath();
  ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.ballPanel;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLORS.ballPanel;
  ctx.beginPath();
  ctx.arc(b.x, b.y, 2.6, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 5.6, b.y + Math.sin(a) * 5.6, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, world, p) {
  const team = TEAMS[p.team];
  const controlled = world.players[world.control] === p && p.team === 'violet';
  const facing = Math.hypot(p.vx, p.vy) > 0.3
    ? Math.atan2(p.vy, p.vx)
    : Math.atan2(world.ball.y - p.y, world.ball.x - p.x);

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER_R + 2, PLAYER_R - 2, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled marker.
  if (controlled && world.phase === 'play') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    const bob = Math.sin(world.time * 6) * 2;
    ctx.moveTo(p.x, p.y - PLAYER_R - 16 + bob);
    ctx.lineTo(p.x - 7, p.y - PLAYER_R - 26 + bob);
    ctx.lineTo(p.x + 7, p.y - PLAYER_R - 26 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Diving keepers stretch sideways toward the ball instead of tilting.
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.dive > 0) ctx.scale(1.35, 0.82);
  // Jersey body.
  ctx.fillStyle = team.jersey;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.jerseyDark;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R, 0, Math.PI);
  ctx.fill();
  // Trim stripe.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R - 4, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // Number.
  ctx.fillStyle = team.trim;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, 1);
  // Head toward facing.
  const hx = Math.cos(facing) * 8;
  const hy = Math.sin(facing) * 8;
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(hx, hy - 6, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(hx, hy - 8, 6.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Keeper gloves.
  if (p.role === 'keeper') {
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(p.x - 13, p.y + 4, 4, 0, Math.PI * 2);
    ctx.arc(p.x + 13, p.y + 4, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life * 1.6);
    ctx.fillStyle = pt.team === 'violet' ? '#a78bfa' : '#facc15';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function pill(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
}

function drawHud(ctx, world) {
  const w = 430;
  const h = 52;
  const x = CX - w / 2;
  const y = 12;
  pill(ctx, x, y, w, h, COLORS.hudBg);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, h / 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Team chips.
  pill(ctx, x + 10, y + 10, 92, 32, TEAMS.violet.jersey);
  pill(ctx, x + w - 102, y + 10, 92, 32, TEAMS.amber.jersey);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('VIOLET', x + 56, y + 27);
  ctx.fillStyle = '#facc15';
  ctx.fillText('AMBER', x + w - 56, y + 27);
  // Score.
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`${world.score.violet}  –  ${world.score.amber}`, CX, y + 26);
  // Clock under the scoreboard, plain text only.
  const urgent = world.clock <= 10 && world.phase === 'play';
  ctx.font = '700 21px system-ui, sans-serif';
  const clockText = formatClock(world.clock);
  const cw = ctx.measureText(clockText).width + 30;
  pill(ctx, CX - cw / 2, y + h + 6, cw, 30, 'rgba(10,8,28,0.75)');
  ctx.fillStyle = urgent ? '#f87171' : '#ffffff';
  ctx.fillText(clockText, CX, y + h + 22);

  // Controls hint, bottom-left, small and quiet.
  ctx.textAlign = 'left';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('WASD / arrows move · mouse aims · click / Space shoots · F passes · Enter starts', 24, VIEW.h - 18);
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8,6,24,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 76px system-ui, sans-serif';
  ctx.fillText('ROOFTOP RUMBLE', CX, 218);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('3-a-side soccer on a city rooftop at dusk — boards keep the ball live', CX, 272);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = '#e9d5ff';
  ctx.fillText('VIOLET  vs  AMBER  ·  90 seconds  ·  most goals wins', CX, 306);
  // Kick-off button.
  const bw = 340;
  const bh = 56;
  const pulse = 1 + Math.sin(world.time * 4) * 0.03;
  ctx.save();
  ctx.translate(CX, 386);
  ctx.scale(pulse, pulse);
  pill(ctx, -bw / 2, -bh / 2, bw, bh, '#7c3aed');
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  rr(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('KICK OFF', 0, 1);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Click the button or press Enter — you steer the marked VIOLET player', CX, 448);
}

function drawGoalFlash(ctx, world) {
  if (world.flash <= 0) return;
  ctx.globalAlpha = Math.min(0.35, world.flash * 0.35);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 18;
  ctx.fillText('GOAL!', CX, 300);
  ctx.shadowBlur = 0;
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[world.scorer].name} scores — ${world.score.violet} : ${world.score.amber}`, CX, 362);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(8,6,24,0.6)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('FULL TIME', CX, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(matchResult(world), CX, 316);
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText(`VIOLET ${world.score.violet}  –  ${world.score.amber} AMBER`, CX, 364);
  const bw = 300;
  const bh = 54;
  pill(ctx, CX - bw / 2, 410, bw, bh, '#7c3aed');
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  rr(ctx, CX - bw / 2, 410, bw, bh, bh / 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillText('PLAY AGAIN', CX, 438);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Click or press Enter to restart the match', CX, 496);
}

export function render(ctx, world) {
  ctx.save();
  if (world.shake > 0) {
    const s = world.shake * 5;
    ctx.translate((world.rng.next() - 0.5) * s, (world.rng.next() - 0.5) * s);
  }
  drawSky(ctx, world.time);
  drawCourt(ctx);
  // Draw order: far goal net is part of the court; players sorted by y.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  drawBall(ctx, world);
  for (const p of sorted) drawPlayer(ctx, world, p);
  drawParticles(ctx, world);
  ctx.restore();
  drawHud(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'goal') drawGoalFlash(ctx, world);
  if (world.phase === 'fulltime') drawFullTime(ctx, world);
}
