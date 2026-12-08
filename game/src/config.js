// Rooftop Rumble — tuning and layout constants.
// A 3-a-side rooftop soccer game at dusk: small court, rebound boards,
// 90-second matches, purple/white VIOLET against black/yellow AMBER.
// Second pass: slightly quicker players and shots after play-testing the
// first build, plus a shared trail length for the ball's motion streak.
// Third pass: a quicker keeper after simulation showed unopposed shots
// beating a slow keeper every possession.

export const VIEW = { w: 1280, h: 720 };

// The court sits below the skyline; the boards ring it on all four sides.
export const COURT = { x: 80, y: 178, w: 1120, h: 412 };
export const BOARD = 14; // rail thickness drawn around the court
export const GOAL_MOUTH = 156; // vertical opening in each end board
export const GOAL_DEPTH = 26; // net depth drawn outside the court

export const MATCH_SECONDS = 90;
export const BALL_R = 9;
export const PLAYER_R = 16;
export const BALL_TRAIL = 8; // motion-streak points kept behind the ball

export const PHYSICS = {
  playerAccel: 0.55,
  playerMaxSpeed: 3.5,
  playerFriction: 0.86,
  keeperMaxSpeed: 3.6,
  ballFriction: 0.988,
  ballMaxSpeed: 13,
  dribbleDist: 26,
  kickDist: 30,
  shootSpeed: 12,
  passSpeed: 7.2,
  tackleDist: 24,
  aiReact: 0.9,
};

export const TEAMS = {
  violet: {
    key: 'violet',
    name: 'VIOLET',
    short: 'VIO',
    jersey: '#7c3aed',
    jerseyDark: '#5b21b6',
    trim: '#ffffff',
    shorts: '#ede9fe',
    skin: ['#f2c89b', '#c68a5e', '#8a5a34'],
    attacks: 1, // attacks the right-hand goal
  },
  amber: {
    key: 'amber',
    name: 'AMBER',
    short: 'AMB',
    jersey: '#111827',
    jerseyDark: '#000000',
    trim: '#facc15',
    shorts: '#facc15',
    skin: ['#f2c89b', '#c68a5e', '#8a5a34'],
    attacks: -1, // attacks the left-hand goal
  },
};

export const COLORS = {
  skyTop: '#1e1b4b',
  skyMid: '#4c1d95',
  skyLow: '#db2777',
  horizon: '#fb923c',
  buildingFar: '#241d4f',
  buildingNear: '#171233',
  windowLit: '#fde68a',
  windowDim: '#3b3566',
  parapet: '#2b2440',
  parapetTop: '#453d6b',
  court: '#0f5132',
  courtLight: '#14663f',
  courtLine: 'rgba(255,255,255,0.85)',
  board: '#8a6b46',
  boardEdge: '#5d452a',
  net: 'rgba(255,255,255,0.75)',
  hudBg: 'rgba(10,8,28,0.88)',
  hudText: '#ffffff',
  ball: '#ffffff',
  ballPanel: '#111827',
  lightWarm: '#ffd166',
  lightCool: '#7dd3fc',
};

// Fixed seed for the painted skyline so every run looks the same.
export const SKYLINE_SEED = 20261208;
