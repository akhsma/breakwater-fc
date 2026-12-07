// Every tuning number and colour for Breakwater FC, in one place. The pitch is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the stands. Goals sit on its left and right edges. */
export const PITCH = { x: 96, y: 108, width: 1088, height: 504 };
export const GOAL_HALF = 72; // half the height of a goal mouth
export const GOAL_DEPTH = 26;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts this long, in seconds, counting down only while the ball is live. */
export const MATCH_SECONDS = 180;

/** Seconds the GOAL banner holds the game before the next kickoff. */
export const GOAL_HOLD = 2.6;
/** Seconds the kickoff whistle holds before play resumes. */
export const KICKOFF_HOLD = 1.0;

export const BALL = {
  radius: 9,
  friction: 1.15, // exponential damping per second while rolling
  stopSpeed: 12,
  maxSpeed: 980,
  gravity: 980, // pulls the ball's height back down
  bounce: 0.42,
  passSpeed: 560,
  shootSpeed: 740,
  shootRise: 240,
  passRise: 60,
};

export const PLAYER = {
  radius: 15,
  accel: 1500,
  maxSpeed: 265,
  sprintMult: 1.32,
  turn: 10, // how fast velocity steers toward the wanted direction
  staminaMax: 100,
  sprintDrain: 26, // stamina per second while sprinting
  staminaRegen: 13,
  staminaLow: 25, // below this, a player is gassed and runs slower
  tiredMult: 0.78,
  stealRadius: 18, // a defender this close to the carrier wins a loose ball
  stealCooldown: 1.1,
  dribbleOffset: 20, // how far ahead of the carrier's feet the ball sits
};

/** How far out a shooter starts to fancy a shot, and how close a defender must be to force a pass. */
export const AI = {
  shootRange: 270,
  shootAngle: 0.62, // cos of the angle to goal the shooter wants
  pressRadius: 70,
  passUnderPressure: 52,
  passSettle: 0.7, // seconds after receiving before a carrier will pass
  reaction: 0.12, // seconds between AI decisions
};

/** The two clubs. Home attacks the right-hand goal, away the left. */
export const TEAMS = [
  {
    name: 'Breakwater FC',
    short: 'BRE',
    shirt: '#17b8a4',
    trim: '#eafaf6',
    shorts: '#0d3b34',
    gk: '#ff5d8f',
    home: true,
  },
  {
    name: 'Harbour Rovers',
    short: 'ROV',
    shirt: '#f2a541',
    trim: '#2b1d05',
    shorts: '#5a3a08',
    gk: '#7c5cff',
    home: false,
  },
];

/** Formation anchors, as fractions of the pitch, from each team's own goal outwards. */
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.28 },
  { role: 'DF', x: 0.24, y: 0.72 },
  { role: 'FW', x: 0.46, y: 0.32 },
  { role: 'FW', x: 0.46, y: 0.68 },
];

export const PALETTE = {
  surround: '#0c241c',
  stand: '#12291f',
  standEdge: '#1d3a2c',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  post: '#f4f6f5',
  ball: '#f8f8f2',
  ballMark: '#22252a',
  shadow: 'rgba(0,0,0,0.30)',
  hud: 'rgba(8,20,14,0.88)',
  hudEdge: 'rgba(255,255,255,0.16)',
  text: '#f2f5f2',
  muted: '#a8b8ae',
  gold: '#ffd34d',
  banner: 'rgba(6,18,12,0.82)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'breakwater-fc.best';
