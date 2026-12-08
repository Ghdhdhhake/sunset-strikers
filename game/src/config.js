// Sunset Strikers — every tuning number, colour and name in one place.
// The pitch is a fixed 1280x720 logical field; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 120 updates a second. */
export const STEP = 1 / 120;

/** The pitch lines, in logical pixels. The goals sit on the left and right. */
export const PITCH = {
  left: 92,
  right: 1188,
  top: 104,
  bottom: 656,
  goalMouth: 132, // height of each goal opening
  goalDepth: 26, // how far the net box reaches behind the line
  boxDepth: 150, // penalty box depth
  boxHeight: 308, // penalty box height
  sixDepth: 58, // six-yard box depth
  sixHeight: 176,
  spotDistance: 104, // penalty spot, from the goal line
  centreRadius: 74,
};

export const MATCH_SECONDS = 150; // real seconds of play…
export const MATCH_MINUTES = 90; // …shown on the clock as a full match

export const PLAYER = {
  radius: 11,
  speed: 208,
  sprintSpeed: 268,
  accel: 1500,
  dribbleOffset: 17, // ball sits this far ahead of its owner
  tackleRange: 26,
  tackleCooldown: 0.55,
  stealWindow: 0.35, // a fresh touch cannot be tackled for this long
};

export const KEEPER = {
  speed: 330,
  lineOffset: 16, // off the goal line, toward play
  reach: 30,
  diveSpeed: 470,
  diveTime: 0.42,
};

export const BALL = {
  radius: 7,
  friction: 1.15, // exponential damping per second while rolling
  bounce: 0.55, // kept speed after hitting a post
  maxShotSpeed: 880,
  passSpeed: 560,
  liftGravity: 620, // px/s^2 pulling a lifted ball back down
};

/** The two clubs. `dir` is the way the team attacks: +1 right, -1 left. */
export const TEAMS = [
  {
    id: 'SUN',
    name: 'Sunset Strikers',
    short: 'SUN',
    dir: 1,
    shirt: '#f6a21e',
    shirtDark: '#c77407',
    shorts: '#1d2a4a',
    socks: '#f6a21e',
    keeper: '#37c978',
  },
  {
    id: 'HAR',
    name: 'Harbour Athletic',
    short: 'HAR',
    dir: -1,
    shirt: '#1fb6b2',
    shirtDark: '#0f7e7c',
    shorts: '#f2f4f6',
    socks: '#1fb6b2',
    keeper: '#e5534b',
  },
];

/**
 * Formation spots as fractions of the pitch (x from the team's own goal,
 * y across the width): keeper, two defenders, a midfielder, a striker.
 */
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.50 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'MF', x: 0.46, y: 0.50 },
  { role: 'FW', x: 0.66, y: 0.44 },
];

export const PALETTE = {
  sky: '#2b1a3e',
  standDark: '#241533',
  standLight: '#3a2154',
  boardA: '#f6a21e',
  boardB: '#173a5e',
  boardC: '#0f7e7c',
  grassA: '#3e9e4f',
  grassB: '#359547',
  grassEdge: '#2c7f3c',
  line: 'rgba(255,255,255,0.92)',
  panel: 'rgba(16,18,32,0.82)',
  panelEdge: 'rgba(255,255,255,0.16)',
  text: '#f5f1e6',
  muted: '#b9b3a4',
  accent: '#ffd34d',
};

export const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

/** Ad boards around the pitch: this game's own invented sponsors. */
export const BOARDS = [
  'SUNSET STRIKERS FC',
  'ORBIT COLA',
  'PIXEL BOOTS',
  'GOLDEN HOUR RADIO',
  'HARBOUR ATHLETIC',
  'TERRACE TEA',
];
