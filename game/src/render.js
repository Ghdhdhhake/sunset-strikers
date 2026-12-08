// Everything drawn on the canvas: the stadium bowl and its crowd, the pitch
// and its markings, the players and the ball, the scoreboard, and the title,
// pause and full-time screens. The renderer only reads the world; all rules
// live in world.js. Menu buttons are laid out here (menuButtons) so main.js
// can hit-test the same rectangles that are drawn.

import { BOARDS, FONT, PALETTE, PITCH, TEAMS, VIEW } from './config.js';
import { makeRandom } from './random.js';

const CENTRE_X = (PITCH.left + PITCH.right) / 2;
const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;
const GOAL_TOP = CENTRE_Y - PITCH.goalMouth / 2;
const GOAL_BOTTOM = CENTRE_Y + PITCH.goalMouth / 2;

const CROWD_COLOURS = ['#e8e3d5', '#c94f42', '#e9b949', '#5b8dd9', '#7fc46a', '#d97fb8', '#8d7fd9', '#e07b39', '#4fb3a9', '#f2f2f2'];
const BOARD_COLOURS = [PALETTE.boardA, PALETTE.boardB, PALETTE.boardC];

/** The clickable buttons of a screen, in logical coordinates. */
export function menuButtons(mode) {
  if (mode === 'title') {
    return [{ id: 'start', x: 490, y: 436, w: 300, h: 58, label: 'KICK OFF' }];
  }
  if (mode === 'fulltime') {
    return [{ id: 'again', x: 490, y: 512, w: 300, h: 56, label: 'PLAY AGAIN' }];
  }
  return [];
}

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.time = 0;
    this.confetti = [];
    this.confettiFor = -1; // celebration clock value the confetti was spawned for
    // The crowd: a fixed scatter of supporters in the stands' bands, each
    // with its own bounce phase, generated once from a fixed seed.
    const rng = makeRandom(20261208);
    this.crowd = [];
    const bands = [
      { x: 6, y: 6, w: 1268, h: 74 },
      { x: 6, y: 640, w: 1268, h: 74 },
      { x: 6, y: 84, w: 52, h: 552 },
      { x: 1222, y: 84, w: 52, h: 552 },
    ];
    for (const band of bands) {
      const count = Math.floor((band.w * band.h) / 260);
      for (let i = 0; i < count; i += 1) {
        this.crowd.push({
          x: band.x + rng() * band.w,
          y: band.y + rng() * band.h,
          r: 1.8 + rng() * 1.6,
          colour: CROWD_COLOURS[Math.floor(rng() * CROWD_COLOURS.length)],
          phase: rng() * Math.PI * 2,
        });
      }
    }
  }

  /** Draw one frame. `ui`: {mode, paused, charge, mouse, dt, muted}. */
  draw(world, ui) {
    const { ctx } = this;
    this.time += ui.dt;
    this.drawStadium(world);
    this.drawPitch();
    this.drawGoals();
    for (const p of world.players) this.drawPlayer(world, p, ui);
    this.drawBall(world);
    this.drawScoreboard(world);
    this.drawConfetti(ui.dt);
    if (world.state === 'goal' && world.celebration) this.drawGoalBanner(world);
    if (ui.mode === 'title') this.drawTitle(world, ui);
    else if (world.state === 'fulltime') this.drawFulltime(world, ui);
    else if (ui.paused) this.drawPaused();
    else this.drawHints(world, ui);
    if (ui.charge > 0 && world.active) this.drawCharge(world, ui.charge);
  }

  excitement(world) {
    if (world.state === 'goal') return 1;
    const nearGoal = Math.min(
      Math.abs(world.ball.x - PITCH.left),
      Math.abs(world.ball.x - PITCH.right),
    );
    return nearGoal < 220 ? 0.45 : 0.12;
  }

  drawStadium(world) {
    const { ctx } = this;
    ctx.fillStyle = PALETTE.standDark;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const glow = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    glow.addColorStop(0, 'rgba(246,162,30,0.20)');
    glow.addColorStop(0.5, 'rgba(246,162,30,0.02)');
    glow.addColorStop(1, 'rgba(20,10,40,0.25)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const bounce = this.excitement(world);
    for (const fan of this.crowd) {
      const hop = Math.abs(Math.sin(this.time * (2.2 + bounce * 3.4) + fan.phase)) * (1.5 + bounce * 5);
      ctx.fillStyle = fan.colour;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - hop, fan.r, 0, Math.PI * 2);
      ctx.fill();
    }
    this.drawBoards();
  }

  drawBoards() {
    const { ctx } = this;
    const boards = BOARDS;
    const topY = 62;
    const bottomY = VIEW.height - 46;
    const segment = (VIEW.width - 116) / boards.length;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < boards.length; i += 1) {
      for (const y of [topY, bottomY]) {
        const x = 58 + i * segment;
        ctx.fillStyle = BOARD_COLOURS[i % BOARD_COLOURS.length];
        ctx.fillRect(x + 2, y, segment - 4, 16);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = `700 10px ${FONT}`;
        ctx.fillText(boards[i], x + segment / 2, y + 8.5);
      }
    }
  }

  drawPitch() {
    const { ctx } = this;
    const { left, right, top, bottom } = PITCH;
    const w = right - left;
    const h = bottom - top;
    // Apron, then striped grass.
    ctx.fillStyle = PALETTE.grassEdge;
    ctx.fillRect(left - 14, top - 12, w + 28, h + 24);
    const stripes = 14;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(left + (w / stripes) * i, top, w / stripes + 1, h);
    }
    const shade = ctx.createLinearGradient(0, top, 0, bottom);
    shade.addColorStop(0, 'rgba(255,190,80,0.10)');
    shade.addColorStop(1, 'rgba(10,30,10,0.12)');
    ctx.fillStyle = shade;
    ctx.fillRect(left, top, w, h);

    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(left, top, w, h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CENTRE_X, top);
    ctx.lineTo(CENTRE_X, bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, PITCH.centreRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Boxes, spots and corner arcs, mirrored for each goal.
    for (const side of [0, 1]) {
      const gx = side === 0 ? left : right;
      const inward = side === 0 ? 1 : -1;
      ctx.strokeRect(
        Math.min(gx, gx + inward * PITCH.boxDepth),
        CENTRE_Y - PITCH.boxHeight / 2,
        PITCH.boxDepth,
        PITCH.boxHeight,
      );
      ctx.strokeRect(
        Math.min(gx, gx + inward * PITCH.sixDepth),
        CENTRE_Y - PITCH.sixHeight / 2,
        PITCH.sixDepth,
        PITCH.sixHeight,
      );
      ctx.beginPath();
      ctx.arc(gx + inward * PITCH.spotDistance, CENTRE_Y, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs: a quarter circle inside the pitch at each corner.
      for (const topCorner of [true, false]) {
        const cy = topCorner ? top : bottom;
        const start = side === 0
          ? (topCorner ? 0 : -Math.PI / 2)
          : (topCorner ? Math.PI / 2 : Math.PI);
        ctx.beginPath();
        ctx.arc(gx, cy, 13, start, start + Math.PI / 2);
        ctx.stroke();
      }
    }
  }

  drawGoals() {
    const { ctx } = this;
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.left : PITCH.right;
      const outward = side === 0 ? -1 : 1;
      const x0 = Math.min(gx, gx + outward * PITCH.goalDepth);
      ctx.fillStyle = 'rgba(240,244,248,0.20)';
      ctx.fillRect(x0, GOAL_TOP, PITCH.goalDepth, PITCH.goalMouth);
      ctx.strokeStyle = 'rgba(240,244,248,0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        const y = GOAL_TOP + (PITCH.goalMouth / 5) * i;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 + PITCH.goalDepth, y);
        ctx.stroke();
      }
      for (let i = 1; i < 3; i += 1) {
        const x = x0 + (PITCH.goalDepth / 3) * i;
        ctx.beginPath();
        ctx.moveTo(x, GOAL_TOP);
        ctx.lineTo(x, GOAL_BOTTOM);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(x0, GOAL_TOP, PITCH.goalDepth, PITCH.goalMouth);
      ctx.fillStyle = '#ffffff';
      for (const gy of [GOAL_TOP, GOAL_BOTTOM]) {
        ctx.beginPath();
        ctx.arc(gx, gy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawPlayer(world, p, ui) {
    const { ctx } = this;
    const team = TEAMS[p.team];
    const shirt = p.role === 'GK' ? team.keeper : team.shirt;
    const shirtDark = p.role === 'GK' ? team.keeper : team.shirtDark;
    const speed = Math.hypot(p.vx, p.vy);
    const bob = speed > 20 ? Math.abs(Math.sin(p.runPhase)) * 2.2 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 10, 12, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    // The human's player wears a golden ring and a bouncing marker.
    if (world.active === p && ui.mode === 'match' && world.state !== 'fulltime') {
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 9, 15, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      const triY = p.y - 30 - Math.abs(Math.sin(this.time * 5)) * 4;
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(p.x, triY + 8);
      ctx.lineTo(p.x - 6, triY);
      ctx.lineTo(p.x + 6, triY);
      ctx.closePath();
      ctx.fill();
    }
    const diving = (p.diving ?? 0) > 0;
    ctx.save();
    ctx.translate(p.x, p.y - bob);
    if (diving) {
      // A keeper at full stretch: body sideways, arms toward the ball.
      ctx.rotate(Math.sign(Math.sin(p.face)) * 0.5);
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#eec39b';
      ctx.beginPath();
      ctx.arc(14 * Math.cos(p.face >= 0 ? 0 : Math.PI), 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    // Boots: two dark dots at the facing edge, alternating as he runs.
    const fx = Math.cos(p.face);
    const fy = Math.sin(p.face);
    const px = -fy;
    const py = fx;
    const stride = speed > 20 ? Math.sin(p.runPhase) * 3.4 : 0;
    ctx.fillStyle = '#20222b';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(fx * 10 + px * 5.5 * s + fx * stride * s, fy * 10 + py * 5.5 * s + fy * stride * s, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shorts (lower ring) and shirt (body).
    ctx.fillStyle = team.shorts;
    ctx.beginPath();
    ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(-fx * 1.6, -fy * 1.6, 10.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shirtDark;
    ctx.beginPath();
    ctx.arc(-fx * 1.6, -fy * 1.6, 10.6, Math.atan2(fy, fx) + 2.2, Math.atan2(fy, fx) + 4.1);
    ctx.lineTo(-fx * 1.6, -fy * 1.6);
    ctx.fill();
    // Head and shirt number.
    ctx.fillStyle = '#eec39b';
    ctx.beginPath();
    ctx.arc(fx * 1.2, fy * 1.2, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = `800 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), -fx * 4.4, -fy * 4.4);
    ctx.restore();
    if (p.stumble > 0) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `800 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('!', p.x, p.y - 24);
    }
  }

  drawBall(world) {
    const { ctx } = this;
    const ball = world.ball;
    const lift = clamp01(ball.z / 120);
    ctx.fillStyle = `rgba(0,0,0,${0.30 - lift * 0.13})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 5, 8 - lift * 2.4, 3.2 - lift * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    const r = 7 * (1 + lift * 0.25);
    const by = ball.y - ball.z * 0.85;
    ctx.fillStyle = '#fbfbf7';
    ctx.beginPath();
    ctx.arc(ball.x, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,30,40,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#26262e';
    const roll = ball.x * 0.06 + ball.y * 0.03;
    for (let i = 0; i < 5; i += 1) {
      const a = roll + (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * r * 0.58, by + Math.sin(a) * r * 0.58, r * 0.20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(ball.x, by, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  drawScoreboard(world) {
    const { ctx } = this;
    const w = 372;
    const x = CENTRE_X - w / 2;
    const y = 14;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, 46, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    // Team chips and names.
    for (const side of [0, 1]) {
      const team = TEAMS[side];
      const chipX = side === 0 ? x + 16 : x + w - 46;
      ctx.fillStyle = team.shirt;
      ctx.fillRect(chipX, y + 13, 30, 20);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 17px ${FONT}`;
      ctx.textAlign = side === 0 ? 'left' : 'right';
      ctx.fillText(team.short, side === 0 ? x + 54 : x + w - 54, y + 24);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${world.score[0]} — ${world.score[1]}`, CENTRE_X - 40, y + 24);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 20px ${FONT}`;
    ctx.textAlign = 'right';
    const clockLabel = world.state === 'fulltime' ? 'FT' : world.clockText();
    ctx.fillText(clockLabel, x + w - 100, y + 24);
  }

  drawHints(world, ui) {
    const { ctx } = this;
    if (ui.mode !== 'match' || world.state === 'fulltime') return;
    ctx.fillStyle = 'rgba(10,12,24,0.55)';
    roundRect(ctx, 330, VIEW.height - 34, 620, 24, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(245,241,230,0.88)';
    ctx.font = `600 12.5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mute = ui.muted ? 'M unmute' : 'M mute';
    ctx.fillText(`WASD / arrows move · J pass · hold K to charge a shot · Shift sprint · C switch · click passes into space · P pause · ${mute}`, CENTRE_X, VIEW.height - 21.5);
  }

  drawCharge(world, charge) {
    const { ctx } = this;
    const p = world.active;
    const w = 46;
    const x = p.x - w / 2;
    const y = p.y - 34;
    ctx.fillStyle = 'rgba(10,12,24,0.6)';
    roundRect(ctx, x - 2, y - 2, w + 4, 9, 4);
    ctx.fill();
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#ffd34d');
    grad.addColorStop(1, '#e5534b');
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, w * clamp01(charge), 5, 2.5);
    ctx.fill();
  }

  drawGoalBanner(world) {
    const { ctx } = this;
    const t = world.celebration.t;
    const team = TEAMS[world.celebration.team];
    const scale = t < 0.22 ? 0.6 + (t / 0.22) * 0.55 : 1.15 - Math.min(0.15, (t - 0.22) * 0.2);
    ctx.save();
    ctx.translate(CENTRE_X, 250);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(12,10,26,0.72)';
    roundRect(ctx, -250, -58, 500, 116, 16);
    ctx.fill();
    ctx.strokeStyle = team.shirt;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = team.shirt;
    ctx.font = `900 62px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, -14);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText(`${team.name}  ·  ${world.score[0]} — ${world.score[1]}`, 0, 34);
    ctx.restore();
  }

  /** Confetti in the scoring team's colours, spawned once per goal. */
  drawConfetti(dt) {
    const { ctx } = this;
    for (const piece of this.confetti) {
      piece.vy += 260 * dt;
      piece.x += piece.vx * dt + Math.sin(piece.x * 0.05 + this.time * 3) * 14 * dt;
      piece.y += piece.vy * dt;
      piece.rot += piece.spin * dt;
      piece.life -= dt;
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rot);
      ctx.globalAlpha = Math.max(0, Math.min(1, piece.life));
      ctx.fillStyle = piece.colour;
      ctx.fillRect(-3.4, -2, 6.8, 4);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    this.confetti = this.confetti.filter((piece) => piece.life > 0 && piece.y < VIEW.height + 12);
  }

  /** Called by main.js when a goal event lands, so the confetti matches it. */
  burstConfetti(teamIndex) {
    const rng = makeRandom(9000 + teamIndex * 131 + this.confetti.length);
    const colours = [TEAMS[teamIndex].shirt, TEAMS[teamIndex].socks, '#ffffff', PALETTE.accent];
    for (let i = 0; i < 130; i += 1) {
      this.confetti.push({
        x: 140 + rng() * (VIEW.width - 280),
        y: -20 - rng() * 190,
        vx: (rng() - 0.5) * 60,
        vy: 30 + rng() * 90,
        rot: rng() * Math.PI,
        spin: (rng() - 0.5) * 9,
        colour: colours[Math.floor(rng() * colours.length)],
        life: 2.6 + rng() * 1.2,
      });
    }
  }

  drawTitle(world, ui) {
    const { ctx } = this;
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, 'rgba(24,10,40,0.66)');
    grad.addColorStop(0.55, 'rgba(24,10,40,0.38)');
    grad.addColorStop(1, 'rgba(24,10,40,0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 21px ${FONT}`;
    ctx.fillText('★  THE GOLDEN HOUR CUP  ★', CENTRE_X, 148);
    const titleGrad = ctx.createLinearGradient(0, 168, 0, 258);
    titleGrad.addColorStop(0, '#ffe9a8');
    titleGrad.addColorStop(0.55, '#f6a21e');
    titleGrad.addColorStop(1, '#d96f06');
    ctx.fillStyle = titleGrad;
    ctx.font = `900 84px ${FONT}`;
    ctx.fillText('SUNSET STRIKERS', CENTRE_X, 216);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText('Five-a-side football at golden hour — you are the Strikers in amber.', CENTRE_X, 282);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 16px ${FONT}`;
    ctx.fillText('Beat Harbour Athletic before the clock runs out. Score more than they do. Simple.', CENTRE_X, 312);
    this.drawButtons(ui, 'title');
    ctx.fillStyle = 'rgba(245,241,230,0.85)';
    ctx.font = `600 14.5px ${FONT}`;
    ctx.fillText('WASD / arrows move · J pass · hold K and release to shoot · Shift sprint · C switch player', CENTRE_X, 548);
    ctx.fillText('Click a patch of grass to pass into space · P pause · M mute', CENTRE_X, 574);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 13px ${FONT}`;
    ctx.fillText('A full match takes about two and a half minutes. The demo behind this screen is the real game, playing itself.', CENTRE_X, 622);
  }

  drawFulltime(world, ui) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(16,8,30,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 560;
    const h = 386;
    const x = CENTRE_X - w / 2;
    const y = 128;
    ctx.fillStyle = 'rgba(18,16,34,0.94)';
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 19px ${FONT}`;
    ctx.fillText('FULL TIME', CENTRE_X, y + 38);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 64px ${FONT}`;
    ctx.fillText(`${world.score[0]} — ${world.score[1]}`, CENTRE_X, y + 96);
    const winner = world.winner();
    ctx.font = `700 21px ${FONT}`;
    ctx.fillStyle = winner === -1 ? PALETTE.text : TEAMS[winner].shirt;
    const line = winner === -1
      ? 'Honours even under the floodlights.'
      : winner === 0
        ? 'Sunset Strikers take the Golden Hour Cup!'
        : 'Harbour Athletic take the Golden Hour Cup.';
    ctx.fillText(line, CENTRE_X, y + 148);
    // Stats rows.
    const shots = world.stats.shots;
    const poss = world.stats.possession;
    const total = Math.max(1, poss[0] + poss[1]);
    const rows = [
      ['Shots', `${shots[0]}`, `${shots[1]}`],
      ['Possession', `${Math.round((poss[0] / total) * 100)}%`, `${Math.round((poss[1] / total) * 100)}%`],
    ];
    ctx.font = `600 16px ${FONT}`;
    rows.forEach(([label, a, b], i) => {
      const ry = y + 196 + i * 38;
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'center';
      ctx.fillText(label, CENTRE_X, ry);
      ctx.fillStyle = TEAMS[0].shirt;
      ctx.textAlign = 'right';
      ctx.fillText(a, CENTRE_X - 90, ry);
      ctx.fillStyle = TEAMS[1].shirt;
      ctx.textAlign = 'left';
      ctx.fillText(b, CENTRE_X + 90, ry);
    });
    // Possession bar.
    const barW = 380;
    const barX = CENTRE_X - barW / 2;
    const barY = y + 196 + 2 * 38 + 6;
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillRect(barX, barY, barW * (poss[0] / total), 8);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillRect(barX + barW * (poss[0] / total), barY, barW * (poss[1] / total), 8);
    this.drawButtons(ui, 'fulltime');
  }

  drawPaused() {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(16,8,30,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 54px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', CENTRE_X, 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText('Press P to play on', CENTRE_X, 380);
  }

  drawButtons(ui, mode) {
    const { ctx } = this;
    for (const button of menuButtons(mode)) {
      const hover = ui.mouse && ui.mouse.x >= button.x && ui.mouse.x <= button.x + button.w &&
        ui.mouse.y >= button.y && ui.mouse.y <= button.y + button.h;
      ctx.fillStyle = hover ? '#ffb63e' : '#f6a21e';
      roundRect(ctx, button.x, button.y, button.w, button.h, 12);
      ctx.fill();
      ctx.fillStyle = '#231303';
      ctx.font = `900 23px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
    }
  }
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
