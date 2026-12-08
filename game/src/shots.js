// The screenshot scenes behind ?shot=match|attack|goal|fulltime (with
// &seed=N). Each one puts the real world into a real match situation — the
// open-play scene is an AI-versus-AI match simulated forward from kickoff,
// the goal scene is a shot struck by the world's own shooting rule — so the
// frame is what the game genuinely looks like, and the same seed always
// stages the same frame.

import { MATCH_SECONDS, PITCH, STEP } from './config.js';

const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;
const DT = STEP * 2; // staging runs at 60 steps a second; the world is stable there

function player(world, team, role) {
  return world.players.find((p) => p.team === team && p.role === role);
}

function place(p, x, y, face) {
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  if (face !== undefined) p.face = face;
}

/** Both teams in their shapes, the ball dead at the centre spot. */
function freshPlay(world, clock, score) {
  world.state = 'play';
  world.stateTimer = 0;
  world.clock = clock;
  world.score = [...score];
  world.ball.owner = null;
  world.ball.target = null;
}

/**
 * Set `world` to the named scene. Returns nothing; main.js renders one frame
 * afterwards and flags the screenshot ready.
 */
export function stageShot(name, world) {
  if (name === 'attack') return stageAttack(world);
  if (name === 'goal') return stageGoal(world);
  if (name === 'fulltime') return stageFulltime(world);
  return stageMatch(world);
}

/** Open play, half an hour in: an AI-versus-AI match run forward from kickoff. */
function stageMatch(world) {
  world.autoAll = true;
  let steps = 0;
  const maxSteps = 60 * 95;
  while (steps < maxSteps) {
    world.step(DT, null);
    steps += 1;
    if (world.clock < 34) continue;
    const ball = world.ball;
    const settled = world.state === 'play' && ball.x > 400 && ball.x < 880 &&
      !(ball.owner && ball.owner.role === 'GK');
    if (settled) break;
  }
  world.autoAll = false;
}

/** The Strikers' striker bearing down on the Harbour box, support arriving. */
function stageAttack(world) {
  freshPlay(world, 62, [1, 0]);
  const striker = player(world, 0, 'FW');
  const mid = player(world, 0, 'MF');
  const wide = player(world, 0, 'DF');
  place(striker, 872, 322, 0.12);
  place(mid, 742, 438, 0.3);
  place(wide, 690, 210, 0);
  place(player(world, 1, 'DF'), 1006, 288, Math.PI);
  const otherBack = world.players.filter((p) => p.team === 1 && p.role === 'DF')[1];
  place(otherBack, 1036, 452, Math.PI);
  place(player(world, 1, 'MF'), 946, 520, Math.PI);
  place(player(world, 1, 'GK'), 1168, 356, Math.PI);
  world.ball.owner = striker;
  world.ball.lastTouch = 0;
  world.ball.touchAt = world.clock;
  const intent = {
    move: { x: 1, y: 0.18 }, sprint: true, pass: false, tackle: false,
    switchPlayer: false, shoot: null, clickPass: null,
  };
  for (let i = 0; i < 34; i += 1) world.step(DT, intent);
}

/** A struck shot, a diving keeper, and the celebration just after it lands. */
function stageGoal(world) {
  for (let attempt = 0; attempt < 9; attempt += 1) {
    freshPlay(world, 88, [1, 0]);
    const striker = player(world, 0, 'FW');
    const startY = 318 + attempt * 14;
    place(striker, 985, startY, 0);
    place(player(world, 0, 'MF'), 800, 470, 0);
    place(player(world, 1, 'DF'), 1020, 238, Math.PI);
    place(player(world, 1, 'GK'), 1170, CENTRE_Y + (attempt % 2 === 0 ? -16 : 16), Math.PI);
    world.ball.x = striker.x + 17;
    world.ball.y = striker.y;
    world.ball.owner = striker;
    world.ball.lastTouch = 0;
    world.shoot(striker, 0.95);
    let steps = 0;
    while (world.state === 'play' && steps < 60 * 3) {
      world.step(DT, null);
      steps += 1;
    }
    if (world.state === 'goal') {
      // A few frames into the celebration: banner up, crowd bouncing.
      for (let i = 0; i < 26; i += 1) world.step(DT, null);
      world.events.length = 0;
      world.events.push({ type: 'goal', team: 0 });
      return;
    }
  }
}

/** The whistle has gone: a 2–1 home win and the full-time panel. */
function stageFulltime(world) {
  freshPlay(world, MATCH_SECONDS, [2, 1]);
  world.state = 'fulltime';
  world.stats.shots = [6, 4];
  world.stats.possession = [86, 64];
  const striker = player(world, 0, 'FW');
  place(striker, 700, 330, 0);
  world.ball.x = 640;
  world.ball.y = 392;
  world.ball.vx = 0;
  world.ball.vy = 0;
  for (let i = 0; i < 20; i += 1) world.step(DT, null);
}
