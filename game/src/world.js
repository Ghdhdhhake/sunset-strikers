// The match simulation: two five-a-side teams, a ball with height, and the
// rules that make it football — kickoffs, throw-ins, corners, goal kicks,
// goals, a clock and a full-time whistle. Everything random comes from one
// seeded stream, so a match replays identically from its seed.
//
// main.js drives the human's player through an intent object; every other
// player (and both teams, when `autoAll` is set for the title-screen demo and
// the screenshot scenes) is steered by the AI in this file.

import { BALL, FORMATION, KEEPER, MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';
import { makeRandom, range } from './random.js';

const CENTRE_X = (PITCH.left + PITCH.right) / 2;
const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;
const GOAL_TOP = CENTRE_Y - PITCH.goalMouth / 2;
const GOAL_BOTTOM = CENTRE_Y + PITCH.goalMouth / 2;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

export class World {
  constructor(seed = 1) {
    this.events = [];
    this.autoAll = false;
    this.reset(seed);
  }

  /** A fresh match: Sunset Strikers kick off. */
  reset(seed = 1) {
    this.rng = makeRandom(seed);
    this.players = [];
    for (let team = 0; team < 2; team += 1) {
      for (let i = 0; i < FORMATION.length; i += 1) {
        const spot = FORMATION[i];
        this.players.push({
          team,
          role: spot.role,
          number: i + 1 + team * 5,
          x: 0, y: 0, vx: 0, vy: 0,
          home: this.formationSpot(team, spot),
          face: TEAMS[team].dir > 0 ? 0 : Math.PI,
          tackleCooldown: 0,
          stumble: 0,
          holdTimer: 0, // a keeper holding the ball before distributing
          runPhase: this.rng() * Math.PI * 2,
        });
      }
    }
    this.ball = { x: CENTRE_X, y: CENTRE_Y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, target: null, touchAt: -9 };
    this.ball.lastTouch = 0;
    this.score = [0, 0];
    this.stats = { shots: [0, 0], possession: [0, 0] };
    this.clock = 0;
    this.state = 'kickoff';
    this.stateTimer = 0.9;
    this.celebration = null;
    this.restart = null;
    this.active = null;
    this.kickoff(0);
  }

  /** A formation spot in absolute pixels for `team`. */
  formationSpot(team, spot) {
    const dir = TEAMS[team].dir;
    const ownGoalX = dir > 0 ? PITCH.left : PITCH.right;
    return {
      x: ownGoalX + dir * spot.x * (PITCH.right - PITCH.left),
      y: PITCH.top + spot.y * (PITCH.bottom - PITCH.top),
    };
  }

  /** The goal a team attacks (the far one) and the one it defends. */
  attackGoalX(team) {
    return TEAMS[team].dir > 0 ? PITCH.right : PITCH.left;
  }

  defendGoalX(team) {
    return TEAMS[team].dir > 0 ? PITCH.left : PITCH.right;
  }

  /** Place both teams for a kickoff by `team`; that team's midfielder takes the ball. */
  kickoff(team) {
    for (const p of this.players) {
      p.x = p.home.x;
      p.y = p.home.y;
      p.vx = 0;
      p.vy = 0;
      p.stumble = 0;
    }
    const taker = this.players.find((p) => p.team === team && p.role === 'MF');
    taker.x = CENTRE_X - TEAMS[team].dir * 14;
    taker.y = CENTRE_Y;
    this.ball.x = CENTRE_X;
    this.ball.y = CENTRE_Y;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.owner = taker;
    this.ball.target = null;
    this.ball.lastTouch = team;
    this.ball.touchAt = this.clock;
    if (this.state !== 'kickoff') {
      this.state = 'kickoff';
      this.stateTimer = 1.0;
    }
  }

  /** Match-clock text, e.g. "63:24", scaled so MATCH_SECONDS reads as 90 minutes. */
  clockText() {
    const shown = Math.min(90 * 60, Math.floor((this.clock / MATCH_SECONDS) * 90 * 60));
    const m = Math.floor(shown / 60);
    const s = shown % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  winner() {
    if (this.score[0] === this.score[1]) return -1;
    return this.score[0] > this.score[1] ? 0 : 1;
  }

  teammatesOf(player) {
    return this.players.filter((p) => p.team === player.team && p !== player);
  }

  opponentsOf(player) {
    return this.players.filter((p) => p.team !== player.team);
  }

  nearestMate(player, includeKeeper = false) {
    let best = null;
    let bestD = Infinity;
    for (const p of this.teammatesOf(player)) {
      if (p.role === 'GK' && !includeKeeper) continue;
      const d = dist(player.x, player.y, p.x, p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  /**
   * Advance the match by dt. `intent` is the human's input for team 0's
   * active player ({move:{x,y}, sprint, pass, tackle, switchPlayer,
   * shoot (a released charge 0..1 or null), clickPass:{x,y}|null}), or null
   * when the AI should steer team 0 as well.
   */
  step(dt, intent) {
    this.stateTimer -= dt;
    if (this.state === 'goal') {
      if (this.celebration) this.celebration.t += dt;
      this.moveBall(dt, true);
      this.idlePlayers(dt);
      if (this.stateTimer <= 0) {
        this.celebration = null;
        this.kickoff(1 - this.lastScorer);
        this.events.push({ type: 'whistle', blasts: 1 });
      }
      return;
    }
    if (this.state === 'fulltime') {
      this.idlePlayers(dt);
      return;
    }
    if (this.state === 'kickoff' || this.state === 'restart') {
      this.idlePlayers(dt);
      if (this.stateTimer <= 0) {
        this.state = 'play';
        if (this.restart) {
          this.takeRestart();
          this.restart = null;
        }
      }
      return;
    }

    // Open play.
    this.clock += dt;
    const ownerTeam = this.ball.owner ? this.ball.owner.team : this.ball.lastTouch;
    this.stats.possession[ownerTeam] += dt;
    if (this.clock >= MATCH_SECONDS) {
      this.state = 'fulltime';
      this.events.push({ type: 'whistle', blasts: 3 });
      return;
    }

    this.pickActive(intent);
    // A corner taker crosses the ball the moment play resumes.
    if (this.ball.owner && this.ball.owner.cornerKick) {
      const taker = this.ball.owner;
      taker.cornerKick = false;
      const goalX = this.attackGoalX(taker.team);
      this.strike(taker, goalX + (goalX < CENTRE_X ? 70 : -70), CENTRE_Y + (this.rng() - 0.5) * 90, 520, 215);
    }
    const intents = new Map();
    for (const p of this.players) {
      if (p === this.active && intent && !this.autoAll) intents.set(p, this.humanIntent(p, intent));
      else intents.set(p, this.aiIntent(p, dt));
    }
    this.currentIntents = intents;
    for (const p of this.players) this.applyIntent(p, intents.get(p), dt);
    this.movePlayers(dt);
    this.moveBall(dt, false);
    this.resolveTouches(dt);
  }

  /** Team 0's human-controlled player: the owner, the pass target, or the nearest to the ball. */
  pickActive(intent) {
    const mine = this.players.filter((p) => p.team === 0 && p.role !== 'GK');
    let next;
    if (this.ball.owner && this.ball.owner.team === 0 && this.ball.owner.role !== 'GK') next = this.ball.owner;
    else if (this.ball.target && this.ball.target.team === 0) next = this.ball.target;
    else {
      next = mine.reduce((a, b) => (dist(a.x, a.y, this.ball.x, this.ball.y) < dist(b.x, b.y, this.ball.x, this.ball.y) ? a : b));
    }
    if (intent && intent.switchPlayer && this.ball.owner?.team !== 0) {
      const sorted = [...mine].sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
      const idx = sorted.indexOf(this.active);
      next = sorted[(idx + 1) % Math.min(3, sorted.length)];
    }
    this.active = next;
  }

  humanIntent(p, intent) {
    const out = { mx: intent.move.x, my: intent.move.y, sprint: intent.sprint, action: null };
    if (intent.clickPass && this.ball.owner === p) {
      out.action = { kind: 'passTo', x: intent.clickPass.x, y: intent.clickPass.y };
    } else if (intent.shoot !== null && intent.shoot !== undefined && this.ball.owner === p) {
      out.action = { kind: 'shoot', charge: intent.shoot };
    } else if (intent.pass) {
      out.action = this.ball.owner === p ? { kind: 'pass' } : { kind: 'tackle' };
    } else if (intent.tackle) {
      out.action = { kind: 'tackle' };
    }
    return out;
  }

  /** The AI's wish for one player this tick: a move direction and maybe an action. */
  aiIntent(p, dt) {
    const ball = this.ball;
    const out = { mx: 0, my: 0, sprint: false, action: null };
    if (p.role === 'GK') return this.keeperIntent(p, out);
    if (p.stumble > 0) return out;

    const ownGoal = { x: this.attackGoalX(p.team), y: CENTRE_Y };
    if (ball.owner === p) {
      // Dribble at the goal, shoot in range, pass when pressed — but a
      // player who has just received the ball settles on it first and
      // carries it away from pressure instead of passing it straight back
      // into the crowd it came from.
      const dGoal = dist(p.x, p.y, ownGoal.x, ownGoal.y);
      const nearestFoe = this.nearestFoe(p);
      const foeD = nearestFoe ? dist(p.x, p.y, nearestFoe.x, nearestFoe.y) : Infinity;
      const settled = this.clock - ball.touchAt > 0.5;
      if ((dGoal < 200 || (dGoal < 250 && foeD < 70)) && ball.z === 0) {
        out.action = { kind: 'shoot', charge: clamp(1 - dGoal / 340, 0.35, 0.95) };
      } else if (settled && foeD < 58) {
        out.action = { kind: 'pass' };
      } else {
        let tx = ownGoal.x;
        let ty = ownGoal.y + clamp((p.y - CENTRE_Y) * -0.4, -50, 50);
        if (nearestFoe && foeD < 130) { // weave away from the presser
          ty += (p.y - nearestFoe.y) * 0.9;
          tx += (p.x - nearestFoe.x) * 0.3;
        }
        this.seek(out, p, tx, ty, true);
      }
      return out;
    }

    if (ball.owner && ball.owner.team === p.team) {
      // Support: hold the shape, shifted toward the ball; the striker makes a run.
      const spot = this.shapeSpot(p);
      if (p.role === 'FW') {
        spot.x += TEAMS[p.team].dir * 60;
        spot.y += clamp((ball.y - CENTRE_Y) * 0.35, -70, 70);
      }
      this.seek(out, p, spot.x, spot.y, false);
      return out;
    }

    if (ball.owner && ball.owner.team !== p.team) {
      // Defend: the nearest two press and tackle; the rest fall back into shape.
      const chasers = this.outfielders(p.team)
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      if (chasers[0] === p || chasers[1] === p) {
        this.seek(out, p, ball.owner.x, ball.owner.y, true);
        if (dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRange + 4) {
          out.action = { kind: 'tackle' };
        }
      } else {
        const spot = this.shapeSpot(p);
        this.seek(out, p, spot.x, spot.y, false);
      }
      return out;
    }

    // Loose ball: the nearest outfielder of each team goes for it.
    const chasers = this.outfielders(p.team)
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (chasers[0] === p || (ball.target && ball.target === p)) {
      const lead = ball.target === p ? 0.12 : 0;
      this.seek(out, p, ball.x + ball.vx * lead, ball.y + ball.vy * lead, true);
    } else {
      const spot = this.shapeSpot(p);
      this.seek(out, p, spot.x, spot.y, false);
    }
    return out;
  }

  keeperIntent(p, out) {
    const ball = this.ball;
    const goalX = this.defendGoalX(p.team);
    const lineX = goalX + (goalX < CENTRE_X ? KEEPER.lineOffset : -KEEPER.lineOffset);
    if (ball.owner === p) {
      // Hold briefly, then punt upfield toward a wide midfielder's side.
      if (p.holdTimer <= 0) out.action = { kind: 'punt' };
      return out;
    }
    // Rush a slow ball loose inside the box.
    const inBox = Math.abs(ball.x - goalX) < PITCH.boxDepth && Math.abs(ball.y - CENTRE_Y) < PITCH.boxHeight / 2;
    if (!ball.owner && inBox && Math.hypot(ball.vx, ball.vy) < 190) {
      this.seek(out, p, ball.x, ball.y, true);
      return out;
    }
    // A struck shot gives no time to shuffle along the line: the keeper
    // holds his ground and trusts the dive (diveTarget) instead.
    const shotFlying = !ball.owner && Math.abs(ball.vx) > 380 &&
      (goalX < CENTRE_X ? ball.vx < 0 : ball.vx > 0) && Math.abs(ball.x - goalX) < 340;
    if (shotFlying) {
      out.keeperDive = this.diveTarget(p);
      return out;
    }
    // Otherwise track the ball's height on the line, ready to dive.
    const targetY = clamp(ball.y, GOAL_TOP + 14, GOAL_BOTTOM - 14);
    const fast = Math.abs(ball.x - goalX) < 300;
    this.seek(out, p, lineX, targetY, fast);
    out.keeperDive = this.diveTarget(p);
    return out;
  }

  /** Where the keeper should lunge if a shot is flying at his goal, else null. */
  diveTarget(p) {
    const ball = this.ball;
    const goalX = this.defendGoalX(p.team);
    if (ball.owner || ball.z < 0) return null;
    // A beat of reaction time: nobody moves the instant the boot swings.
    if (this.clock - (ball.struckAt ?? -9) < 0.12) return null;
    const toward = goalX < CENTRE_X ? ball.vx < -240 : ball.vx > 240;
    if (!toward) return null;
    const t = (goalX - ball.x) / ball.vx;
    if (t < 0 || t > 0.9) return null;
    const y = ball.y + ball.vy * t;
    if (y < GOAL_TOP - 26 || y > GOAL_BOTTOM + 26) return null;
    if (Math.abs(y - p.y) < 20) return null;
    return { x: goalX + (goalX < CENTRE_X ? 8 : -8), y: clamp(y, GOAL_TOP - 6, GOAL_BOTTOM + 6) };
  }

  outfielders(team) {
    return this.players.filter((p) => p.team === team && p.role !== 'GK');
  }

  nearestFoe(p) {
    let best = null;
    let bestD = Infinity;
    for (const foe of this.opponentsOf(p)) {
      const d = dist(p.x, p.y, foe.x, foe.y);
      if (d < bestD) { bestD = d; best = foe; }
    }
    return best;
  }

  /** The player's home spot, shifted as a team shape toward the ball. */
  shapeSpot(p) {
    const ball = this.ball;
    return {
      x: clamp(p.home.x + (ball.x - CENTRE_X) * 0.22, PITCH.left + 16, PITCH.right - 16),
      y: clamp(p.home.y + (ball.y - CENTRE_Y) * 0.16, PITCH.top + 16, PITCH.bottom - 16),
    };
  }

  /** Fill an intent with the direction toward a point; sprint when far or asked. */
  seek(out, p, tx, ty, eager) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) return;
    out.mx = dx / d;
    out.my = dy / d;
    out.sprint = eager && d > 90;
    out.arrive = d; // movers slow down inside a body's width of the target
  }

  /** Carry out one player's action (pass, shoot, tackle, punt) if it may. */
  applyIntent(p, intent, dt) {
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.stumble = Math.max(0, p.stumble - dt);
    p.holdTimer = Math.max(0, p.holdTimer - dt);
    const action = intent && intent.action;
    if (!action || p.stumble > 0) return;
    const ball = this.ball;
    if (action.kind === 'shoot' && ball.owner === p) this.shoot(p, action.charge);
    else if (action.kind === 'pass' && ball.owner === p) this.pass(p, this.bestPassTarget(p));
    else if (action.kind === 'passTo' && ball.owner === p) this.passToPoint(p, action.x, action.y);
    else if (action.kind === 'punt' && ball.owner === p) this.punt(p);
    else if (action.kind === 'tackle' && ball.owner && ball.owner.team !== p.team) this.tackle(p, ball.owner);
  }

  /** The teammate a pass should go to: open, forward, and down a clear lane. */
  bestPassTarget(p) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of this.teammatesOf(p)) {
      if (mate.role === 'GK') continue;
      const d = dist(p.x, p.y, mate.x, mate.y);
      if (d < 24) continue;
      let nearest = Infinity;
      let lane = Infinity;
      for (const foe of this.opponentsOf(p)) {
        nearest = Math.min(nearest, dist(mate.x, mate.y, foe.x, foe.y));
        lane = Math.min(lane, dist((p.x + mate.x) / 2, (p.y + mate.y) / 2, foe.x, foe.y));
      }
      const forward = (mate.x - p.x) * TEAMS[p.team].dir;
      const blocked = Math.max(0, 62 - lane) * 2.4; // a presser standing in the lane
      const score = nearest * 1.4 + forward * 0.7 - d * 0.35 - blocked;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return best ?? this.nearestMate(p);
  }

  /** Strike the ball from its owner toward a point with a speed and a lift. */
  strike(p, tx, ty, speed, lift) {
    const ball = this.ball;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.owner = null;
    ball.target = null;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.vz = lift;
    ball.lastTouch = p.team;
    ball.touchAt = this.clock;
    ball.struckAt = this.clock;
    this.events.push({ type: 'kick', power: clamp(speed / BALL.maxShotSpeed, 0.2, 1) });
  }

  shoot(p, charge) {
    const goalX = this.attackGoalX(p.team);
    // Aim at the corner away from the keeper — a shot at the middle of the
    // goal is a shot at the keeper, and he saves those all day.
    const keeper = this.players.find((q) => q.team !== p.team && q.role === 'GK');
    const farPost = keeper && keeper.y < CENTRE_Y ? GOAL_BOTTOM - 13 : GOAL_TOP + 13;
    const aimY = clamp(farPost + (this.rng() - 0.5) * 22, GOAL_TOP + 7, GOAL_BOTTOM - 7);
    const speed = 430 + charge * (BALL.maxShotSpeed - 430);
    const lift = charge > 0.55 ? (charge - 0.55) * 340 : 0;
    this.stats.shots[p.team] += 1;
    this.strike(p, goalX, aimY, speed, lift);
  }

  pass(p, receiver) {
    if (!receiver) return;
    const lead = 0.16;
    const tx = receiver.x + receiver.vx * lead;
    const ty = receiver.y + receiver.vy * lead;
    const d = dist(this.ball.x, this.ball.y, tx, ty);
    this.strike(p, tx, ty, clamp(d * 2.6, 260, BALL.passSpeed), 0);
    this.ball.target = receiver;
  }

  /** A pass into space toward a clicked point; the nearest teammate runs onto it. */
  passToPoint(p, x, y) {
    const tx = clamp(x, PITCH.left + 8, PITCH.right - 8);
    const ty = clamp(y, PITCH.top + 8, PITCH.bottom - 8);
    let best = null;
    let bestD = Infinity;
    for (const mate of this.teammatesOf(p)) {
      if (mate.role === 'GK') continue;
      const d = dist(tx, ty, mate.x, mate.y);
      if (d < bestD) { bestD = d; best = mate; }
    }
    const d = dist(this.ball.x, this.ball.y, tx, ty);
    this.strike(p, tx, ty, clamp(d * 2.6, 260, BALL.passSpeed + 60), 0);
    this.ball.target = best;
  }

  /** The keeper's clearance: long, high and toward the far touchline. */
  punt(p) {
    const dir = TEAMS[p.team].dir;
    const tx = CENTRE_X + dir * range(this.rng, 60, 240);
    const ty = CENTRE_Y + (this.rng() < 0.5 ? -1 : 1) * range(this.rng, 90, 190);
    this.strike(p, tx, ty, 700, 300);
  }

  tackle(p, owner) {
    if (p.tackleCooldown > 0) return;
    if (dist(p.x, p.y, owner.x, owner.y) > PLAYER.tackleRange) return;
    p.tackleCooldown = PLAYER.tackleCooldown;
    const fresh = this.clock - this.ball.touchAt < PLAYER.stealWindow;
    if (!fresh && this.rng() < 0.62) {
      this.ball.owner = p;
      this.ball.target = null;
      this.ball.lastTouch = p.team;
      this.ball.touchAt = this.clock;
      this.events.push({ type: 'tackle' });
    } else {
      p.stumble = 0.38;
      this.events.push({ type: 'thud' });
    }
  }

  /** Move every player by its intent (already stored on the intent map pass). */
  movePlayers(dt) {
    for (const p of this.players) {
      const intent = this.currentIntents?.get(p);
      let mx = intent ? intent.mx : 0;
      let my = intent ? intent.my : 0;
      let top = p.role === 'GK' ? KEEPER.speed : PLAYER.speed;
      if (intent && intent.sprint) top = p.role === 'GK' ? KEEPER.speed : PLAYER.sprintSpeed;
      if (this.ball.owner === p) top = Math.min(top, 236); // dribbling caps the pace
      if (p.stumble > 0) { mx = 0; my = 0; }
      if (intent && intent.arrive !== undefined && intent.arrive < 26) top *= 0.45;
      // A diving keeper lunges at full stretch toward the dive target.
      if (p.role === 'GK' && intent && intent.keeperDive) {
        const dive = intent.keeperDive;
        const d = dist(p.x, p.y, dive.x, dive.y);
        if (d > 4) {
          mx = (dive.x - p.x) / d;
          my = (dive.y - p.y) / d;
          top = KEEPER.diveSpeed;
          p.diving = KEEPER.diveTime;
        }
      }
      p.diving = Math.max(0, (p.diving ?? 0) - dt);
      const tx = mx * top;
      const ty = my * top;
      const blend = clamp(PLAYER.accel * dt / top, 0, 1);
      p.vx += (tx - p.vx) * blend;
      p.vy += (ty - p.vy) * blend;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 12) p.face = Math.atan2(p.vy, p.vx);
      p.runPhase += speed * dt * 0.11;
      // Players stay on the pitch (keepers may step into their goal mouth).
      const inGoalLane = Math.abs(p.y - CENTRE_Y) < PITCH.goalMouth / 2 + 8;
      const minX = p.role === 'GK' && inGoalLane ? PITCH.left - PITCH.goalDepth + 6 : PITCH.left - 4;
      const maxX = p.role === 'GK' && inGoalLane ? PITCH.right + PITCH.goalDepth - 6 : PITCH.right + 4;
      p.x = clamp(p.x, minX, maxX);
      p.y = clamp(p.y, PITCH.top - 2, PITCH.bottom + 2);
    }
  }

  /** Move the ball: with its owner, or as a free projectile with height. */
  moveBall(dt, frozen) {
    const ball = this.ball;
    if (ball.owner) {
      const o = ball.owner;
      const fx = Math.cos(o.face);
      const fy = Math.sin(o.face);
      ball.x = o.x + fx * PLAYER.dribbleOffset;
      ball.y = o.y + fy * PLAYER.dribbleOffset;
      ball.z = 0;
      ball.vx = o.vx;
      ball.vy = o.vy;
      ball.vz = 0;
      return;
    }
    if (frozen) return;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= BALL.liftGravity * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = Math.abs(ball.vz) > 130 ? -ball.vz * 0.42 : 0;
      }
    }
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 6 && ball.z === 0) { ball.vx = 0; ball.vy = 0; }

    // Posts: bounce off the two uprights of each goal.
    for (const gx of [PITCH.left, PITCH.right]) {
      for (const gy of [GOAL_TOP, GOAL_BOTTOM]) {
        const d = dist(ball.x, ball.y, gx, gy);
        if (d < BALL.radius + 3 && d > 0.01) {
          const nx = (ball.x - gx) / d;
          const ny = (ball.y - gy) / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= (1 + BALL.bounce) * dot * nx;
            ball.vy -= (1 + BALL.bounce) * dot * ny;
            this.events.push({ type: 'post' });
          }
        }
      }
    }

    // Goal lines.
    if (ball.x <= PITCH.left - 4 || ball.x >= PITCH.right + 4) {
      const leftGoal = ball.x < CENTRE_X;
      const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
      const conceding = leftGoal ? 0 : 1; // team whose goal it is
      if (inMouth && ball.z < 66) {
        this.onGoal(1 - conceding);
        // Let the ball run into the net and die there.
        ball.x = clamp(ball.x, PITCH.left - PITCH.goalDepth + 6, PITCH.right + PITCH.goalDepth - 6);
        ball.vx *= 0.2;
        ball.vy *= 0.2;
        return;
      }
      if (ball.x < PITCH.left - PITCH.goalDepth || ball.x > PITCH.right + PITCH.goalDepth) {
        // Behind the goal (should not happen) — treat as a goal kick.
        this.startRestart('goalkick', conceding, clamp(ball.x, PITCH.left, PITCH.right), CENTRE_Y);
        return;
      }
      if (inMouth) return; // flying over the bar inside the mouth line — falls as a goal kick below
      const attacking = 1 - conceding;
      if (ball.lastTouch === attacking) this.startRestart('goalkick', conceding, ball.x, ball.y);
      else this.startRestart('corner', attacking, ball.x, ball.y);
      return;
    }
    // Touchlines.
    if (ball.y <= PITCH.top - 2 || ball.y >= PITCH.bottom + 2) {
      if (ball.z > 30) return; // a high ball comes back down inside
      this.startRestart('throw', 1 - ball.lastTouch, ball.x, clamp(ball.y, PITCH.top, PITCH.bottom));
    }
  }

  /** A goal: score it, celebrate, and line up the restart for the conceding team. */
  onGoal(scoringTeam) {
    this.score[scoringTeam] += 1;
    this.lastScorer = scoringTeam;
    this.state = 'goal';
    this.stateTimer = 2.8;
    this.celebration = { team: scoringTeam, t: 0 };
    this.events.push({ type: 'goal', team: scoringTeam });
    this.events.push({ type: 'whistle', blasts: 1 });
  }

  /**
   * Set up a throw-in, corner or goal kick for `team` near (x, y): the ball is
   * placed, the nearest player of the team walks to it during the restart
   * pause, and play resumes with him as its owner.
   */
  startRestart(kind, team, x, y) {
    const ball = this.ball;
    ball.owner = null;
    ball.target = null;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
    if (kind === 'throw') {
      ball.x = clamp(x, PITCH.left + 12, PITCH.right - 12);
      ball.y = y <= CENTRE_Y ? PITCH.top + 4 : PITCH.bottom - 4;
    } else if (kind === 'corner') {
      const leftSide = x < CENTRE_X;
      ball.x = leftSide ? PITCH.left + 10 : PITCH.right - 10;
      ball.y = y <= CENTRE_Y ? PITCH.top + 10 : PITCH.bottom - 10;
    } else { // goal kick: on the edge of the six-yard box of the team's own goal
      const goalX = this.defendGoalX(team);
      ball.x = goalX + (goalX < CENTRE_X ? PITCH.sixDepth : -PITCH.sixDepth);
      ball.y = CENTRE_Y + (y <= CENTRE_Y ? -30 : 30);
    }
    this.state = 'restart';
    this.stateTimer = 0.85;
    this.restart = { kind, team };
    this.events.push({ type: 'whistle', blasts: 1 });
  }

  /** The restart pause is over: hand the ball to the taker. */
  takeRestart() {
    const { kind, team } = this.restart;
    const ball = this.ball;
    let taker;
    if (kind === 'goalkick') {
      taker = this.players.find((p) => p.team === team && p.role === 'GK');
    } else {
      taker = this.outfielders(team)
        .reduce((a, b) => (dist(a.x, a.y, ball.x, ball.y) < dist(b.x, b.y, ball.x, ball.y) ? a : b));
    }
    taker.x = ball.x - Math.cos(taker.face) * 4;
    taker.y = ball.y - Math.sin(taker.face) * 4;
    // Face the pitch (and, for a corner, the far post).
    taker.face = Math.atan2(CENTRE_Y - taker.y, (this.attackGoalX(team)) - taker.x);
    taker.x = ball.x - Math.cos(taker.face) * (PLAYER.dribbleOffset - 2);
    taker.y = ball.y - Math.sin(taker.face) * (PLAYER.dribbleOffset - 2);
    ball.owner = taker;
    ball.lastTouch = team;
    ball.touchAt = this.clock;
    if (kind === 'corner') taker.cornerKick = true;
  }

  /** First touches, keeper saves and catches, when the free ball meets a player. */
  resolveTouches(dt) {
    const ball = this.ball;
    if (ball.owner || this.state !== 'play') return;
    const speed = Math.hypot(ball.vx, ball.vy);
    // The nearest player in reach takes the touch — never simply the first
    // in the squad list, which would hand every scramble to one team.
    let toucher = null;
    let toucherD = Infinity;
    for (const p of this.players) {
      const reach = PLAYER.radius + BALL.radius + (p.role === 'GK' ? 5 : 3);
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d > reach || ball.z > 58) continue;
      if (ball.target && ball.target !== p && ball.lastTouch === p.team) continue; // let the receiver have it
      if (d < toucherD) { toucherD = d; toucher = p; }
    }
    // A keeper in reach of a ball near his own goal takes precedence: he is
    // the one player whose job is to be first to it there.
    const keeper = this.players.find((q) => q.role === 'GK' &&
      Math.abs(ball.x - this.defendGoalX(q.team)) < PITCH.boxDepth + 26 &&
      dist(q.x, q.y, ball.x, ball.y) <= PLAYER.radius + BALL.radius + 5 && ball.z <= 58);
    if (keeper) toucher = keeper;
    if (!toucher) return;
    const p = toucher;
    if (p.role === 'GK') {
      const myGoal = this.defendGoalX(p.team);
      const nearGoal = Math.abs(ball.x - myGoal) < PITCH.boxDepth + 26;
      if (nearGoal && speed > 300 && ball.z < 46) {
        // Parry: knock the ball away from the goal with a strong deflection.
        const away = myGoal < CENTRE_X ? 1 : -1;
        ball.vx = away * speed * 0.55;
        ball.vy += (ball.y < p.y ? -1 : 1) * speed * 0.5 + (this.rng() - 0.5) * 120;
        ball.vz = 140;
        ball.z = Math.max(ball.z, 2);
        ball.lastTouch = p.team;
        ball.touchAt = this.clock;
        this.events.push({ type: 'save' });
        return;
      }
      if (speed <= 300) {
        ball.owner = p;
        ball.target = null;
        ball.lastTouch = p.team;
        ball.touchAt = this.clock;
        p.holdTimer = 0.85;
      }
      return;
    }
    if (speed > 620) {
      // Only the fiercest balls bounce off a body rather than sticking.
      ball.vx *= -0.25;
      ball.vy *= -0.25;
      ball.lastTouch = p.team;
      ball.touchAt = this.clock;
      this.events.push({ type: 'thud' });
      return;
    }
    if (ball.target && ball.target !== p && speed > 380) {
      // A struck pass is not controlled by a body it brushes on the way: it
      // spills loose off him, and only the receiver (or anyone meeting a
      // slower ball) takes it cleanly.
      ball.vx *= 0.32;
      ball.vy = ball.vy * 0.32 + (ball.y < p.y ? -46 : 46);
      ball.target = null;
      ball.lastTouch = p.team;
      ball.touchAt = this.clock;
      this.events.push({ type: 'thud' });
      return;
    }
    ball.owner = p;
    ball.target = null;
    ball.lastTouch = p.team;
    ball.touchAt = this.clock;
  }

  /** During pauses the players drift back toward their shape; the clock rests. */
  idlePlayers(dt) {
    for (const p of this.players) {
      if (this.state === 'goal' && this.celebration) {
        // The scoring team stays and bounces (the renderer animates it); the
        // conceding team trudges back toward its shape.
        if (p.team !== this.celebration.team) {
          const target = this.shapeSpot(p);
          const dx = target.x - p.x;
          const dy = target.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > 6) {
            p.x += (dx / d) * 60 * dt;
            p.y += (dy / d) * 60 * dt;
          }
        }
        continue;
      }
      if (this.state === 'restart' && this.restart) {
        // The taker walks to the ball; everyone else takes up a position.
        const ball = this.ball;
        const isTakerTeam = p.team === this.restart.team;
        const nearBall = isTakerTeam && p.role !== 'GK' &&
          dist(p.x, p.y, ball.x, ball.y) <= Math.min(...this.outfielders(this.restart.team).map((q) => dist(q.x, q.y, ball.x, ball.y))) + 1;
        const target = nearBall ? { x: ball.x, y: ball.y } : this.shapeSpot(p);
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          p.x += (dx / d) * 130 * dt;
          p.y += (dy / d) * 130 * dt;
        }
        continue;
      }
      const spot = this.shapeSpot(p);
      const dx = spot.x - p.x;
      const dy = spot.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        p.x += (dx / d) * 90 * dt;
        p.y += (dy / d) * 90 * dt;
      }
    }
  }
}
