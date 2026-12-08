// Sunset Strikers — boot and the frame loop. Owns the screens (title, match,
// pause, full time), turns Input into the human's intent for world.step,
// drains the world's events into sound and confetti, and handles the
// screenshot mode (?shot=<scene>&seed=N) that stages one deterministic frame
// and raises window.__shotReady for the maker's screenshot script.

import { STEP, VIEW } from './config.js';
import { World } from './world.js';
import { Renderer, menuButtons } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? '1') || 1;

const renderer = new Renderer(ctx);
const sound = new SoundBank();
const world = new World(seed);

// ---- Screenshot mode: stage the scene, paint it once, flag it ready. ----
if (params.has('shot')) {
  stageShot(params.get('shot'), world);
  for (const event of world.events) {
    if (event.type === 'goal') renderer.burstConfetti(event.team);
  }
  world.events.length = 0;
  const ui = { mode: 'match', paused: false, charge: 0, mouse: { x: -99, y: -99 }, dt: 1 / 30, muted: false };
  renderer.draw(world, ui);
  requestAnimationFrame(() => {
    // A few extra paints let the goal confetti fall into the frame.
    const settle = { ...ui, dt: 0.12 };
    for (let i = 0; i < 6; i += 1) renderer.draw(world, settle);
    window.__shotReady = true;
  });
} else {
  play();
}

function play() {
  const input = new Input(canvas);
  let mode = 'title'; // 'title' | 'match'
  let paused = false;
  let muted = false;
  world.autoAll = true; // the title screen demos the real game, playing itself
  window.__game = { world, get mode() { return mode; } };

  function startMatch() {
    world.reset((Math.random() * 1e9) >>> 0);
    world.autoAll = false;
    mode = 'match';
    paused = false;
    sound.unlock();
    sound.whistle(1);
  }

  function handleClick(point) {
    sound.unlock();
    const buttons = mode === 'title' ? menuButtons('title')
      : world.state === 'fulltime' ? menuButtons('fulltime')
        : [];
    for (const button of buttons) {
      if (point.x >= button.x && point.x <= button.x + button.w &&
        point.y >= button.y && point.y <= button.y + button.h) {
        sound.click();
        startMatch();
        return null;
      }
    }
    return mode === 'match' && !paused ? point : null;
  }

  let last = performance.now();
  let accumulator = 0;
  let lastStatus = '';

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;

    // Buttons and clicks first: a click on a menu starts the match, a click
    // on the grass is a pass into space.
    let clickPass = null;
    for (const click of input.drainClicks()) {
      const used = handleClick(click);
      if (used) clickPass = used;
    }
    if (input.pressed('Enter')) {
      if (mode === 'title' || world.state === 'fulltime') startMatch();
    }
    if (input.pressed('KeyM')) {
      muted = !muted;
      sound.setMuted(muted);
    }
    if (input.pressed('KeyP') && mode === 'match' && world.state !== 'fulltime') {
      paused = !paused;
    }

    const shootRelease = input.takeShootRelease();
    let intent = null;
    if (mode === 'match' && !paused) {
      const axis = input.axis();
      intent = {
        move: axis,
        sprint: input.sprint,
        pass: input.pressed('KeyJ', 'KeyZ'),
        tackle: false,
        switchPlayer: input.pressed('KeyC'),
        shoot: shootRelease,
        clickPass,
      };
    }

    if (!paused) {
      accumulator += dt;
      let guard = 0;
      while (accumulator >= STEP && guard < 40) {
        world.step(STEP, intent);
        intent = intent && { ...intent, pass: false, switchPlayer: false, shoot: null, clickPass: null };
        accumulator -= STEP;
        guard += 1;
      }
      if (guard === 40) accumulator = 0;
      if (mode === 'title' && world.state === 'fulltime') {
        world.reset((Math.random() * 1e9) >>> 0);
        world.autoAll = true;
      }
    }

    // Sound and confetti follow the world's events.
    for (const event of world.events) {
      if (event.type === 'kick') sound.kick(event.power);
      else if (event.type === 'whistle') sound.whistle(event.blasts);
      else if (event.type === 'goal') renderer.burstConfetti(event.team);
      else if (event.type === 'tackle' || event.type === 'thud' || event.type === 'save' || event.type === 'post') sound.thud();
    }
    world.events.length = 0;
    sound.setExcitement(world.state === 'goal' ? 1 : 0.15);

    const ui = {
      mode,
      paused,
      charge: mode === 'match' ? input.shootCharge : 0,
      mouse: input.mouse,
      dt,
      muted,
    };
    renderer.draw(world, ui);

    const line = `${world.score[0]}–${world.score[1]}, ${world.state === 'fulltime' ? 'full time' : world.clockText()}`;
    if (line !== lastStatus) {
      status.textContent = `Sunset Strikers ${line}`;
      lastStatus = line;
    }
    input.endFrame();
  }
  requestAnimationFrame(frame);
}

export { VIEW };
