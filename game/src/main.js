// AEROLITH — Canyon Flight. Entry point: canvas setup, the state machine
// (title attract mode, play, pause, game over), fixed-step simulation and
// the render loop. ?shot=cover|title|night|end stages a screenshot scene.
import { VIEW, STEP } from './config.js';
import { World, EVENT_RING, EVENT_PERFECT, EVENT_HIT, EVENT_STAR, EVENT_OVER, EVENT_NEAR, EVENT_WIN } from './world.js';
import { draw, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_OVER } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { stageShot, autopilot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261219;
const world = new World(seed);
const sound = new Sound();

let best = 0;
try {
  best = Number(localStorage.getItem('aerolith-best')) || 0;
} catch { /* storage unavailable: best simply does not persist */ }

let screen = SCREEN_TITLE;
let isBest = false;
let rollQueued = false;
let shotView = null;

if (params.has('shot')) {
  shotView = stageShot(params.get('shot'), world);
  screen = shotView.screen;
  best = shotView.best;
  isBest = Boolean(shotView.isBest);
}

function announce(text) {
  status.textContent = text;
}

function startRun() {
  world.reset();
  screen = SCREEN_PLAY;
  isBest = false;
  sound.start();
  announce('Takeoff. Rescue six supply pods, then land.');
}

const input = new Input(canvas, {
  pause() {
    if (screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSE;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSE) {
      screen = SCREEN_PLAY;
      announce('Resumed.');
    }
  },
  restart() {
    if (screen !== SCREEN_TITLE) startRun();
  },
  mute() {
    const muted = sound.toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  },
  confirm() {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRun();
  },
  roll() {
    if (screen === SCREEN_PLAY) rollQueued = true;
  },
});

function handleEvents(events) {
  if (events & EVENT_PERFECT) sound.perfect(world.combo);
  else if (events & EVENT_RING) sound.ring(world.combo);
  if (events & EVENT_STAR) sound.star();
  if (events & EVENT_NEAR) sound.nearMiss();
  if (events & EVENT_HIT) sound.hit();
  if (events & EVENT_WIN) {
    screen = SCREEN_OVER;
    sound.perfect(9);
    isBest = world.score > best;
    if (isBest) {
      best = world.score;
      try { localStorage.setItem('aerolith-best', String(Math.floor(best))); } catch { /* ignore */ }
    }
    announce(`Mission complete. Score ${Math.floor(world.score)}.`);
  }
  if (events & EVENT_OVER) {
    screen = SCREEN_OVER;
    sound.gameOver();
    isBest = world.score > best;
    if (isBest) {
      best = world.score;
      try { localStorage.setItem('aerolith-best', String(Math.floor(best))); } catch { /* ignore */ }
    }
    announce(`Aircraft down. Score ${Math.floor(world.score)}.`);
  }
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  if (shotView) {
    // Screenshot scenes hold still: one exact frame, redrawn as-is.
    draw(ctx, world, { screen, best, isBest, boosting: shotView.boosting });
    return;
  }

  accumulator += dt;
  let boosting = false;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    if (screen === SCREEN_PLAY) {
      const controls = input.read(world.plane);
      controls.roll = rollQueued;
      if (rollQueued && world.boost >= 18) sound.roll();
      rollQueued = false;
      boosting = controls.boost && world.boost > 1;
      handleEvents(world.step(STEP, controls));
      if (screen !== SCREEN_PLAY) break;
    } else if (screen === SCREEN_TITLE) {
      // Attract mode: the autopilot flies the canyon behind the title.
      world.hull = 100;
      world.step(STEP, autopilot(world));
    } else if (screen === SCREEN_OVER) {
      world.time += STEP; // keep lights blinking behind the stats
      world.shake = Math.max(0, world.shake - STEP * 1.8);
      world.flash = Math.max(0, world.flash - STEP * 2.4);
    }
  }
  sound.setSpeed(screen === SCREEN_PLAY ? world.plane.speed : 0, boosting);
  draw(ctx, world, { screen, best, isBest, boosting });
}
requestAnimationFrame(frame);
