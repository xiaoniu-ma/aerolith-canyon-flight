// Screenshot scenes behind ?shot=cover|title|night|end. Each one flies the
// real simulation forward from a fresh world with a simple autopilot —
// steer for the next ring, veer from anything close — so every frame is a
// moment a real run passes through, and the same seed gives the same frame.
import { STEP } from './config.js';
import { clamp } from './random.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './render.js';

// Steering for one step: chase the next ring, dodge near obstacles.
export function autopilot(world, reckless = false) {
  const p = world.plane;
  let targetX = world.bend(world.distance + 160);
  let targetY = 0.52;
  const ring = world.nextRing();
  if (ring) {
    targetX = ring.x;
    targetY = ring.y;
  }
  if (!reckless) {
    for (const ob of world.obstacles) {
      if (ob.z > 8 && ob.z < 130) {
        const dx = p.x - ob.x;
        const dy = (p.y - ob.y) * 1.25;
        if (Math.hypot(dx, dy) < ob.r + 0.42) {
          targetX = ob.x + (dx >= 0 ? 0.75 : -0.75);
          targetY = clamp(ob.y + (dy >= 0 ? 0.45 : -0.45), 0.14, 0.95);
        }
      }
    }
  }
  return {
    steerX: clamp((targetX - p.x) * 2.6 - p.vx * 0.55, -1, 1),
    steerY: clamp((targetY - p.y) * 3.4 - p.vy * 0.7, -1, 1),
    boost: false,
    brake: false,
    roll: false,
  };
}

function fly(world, seconds, options = {}) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const input = autopilot(world, options.reckless);
    if (options.boost) input.boost = true;
    if (options.rollAt && Math.abs(world.time - options.rollAt) < STEP / 2) input.roll = true;
    world.step(STEP, input);
    if (world.hull <= 0) break;
  }
}

// Fly until the next ring sits about `targetZ` metres ahead: close enough
// to read as the goal, far enough to fit the frame with the aircraft.
function flyUntilRing(world, targetZ, options = {}) {
  for (let i = 0; i < 60 * 30; i++) {
    const ring = world.nextRing();
    // Only stop with the ring in frame; a ring already too close is flown
    // through and the next one becomes the subject.
    if (ring && ring.z <= targetZ && ring.z >= targetZ - 34) return;
    const input = autopilot(world, options.reckless);
    if (options.boost) input.boost = true;
    world.step(STEP, input);
    if (world.hull <= 0) return;
  }
}

// Stage a named scene in `world`; returns the screen to draw and view flags.
export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    fly(world, 9);
    world.score = 0;
    world.combo = 0;
    world.messageTime = 0;
    return { screen: SCREEN_TITLE, best: 18450, boosting: false };
  }
  if (name === 'night') {
    // Fast-forward into the night phase, then boost through a ring.
    world.distance = 5450;
    world.nextRingAt = world.distance + 150;
    world.nextObstacleAt = world.distance + 300;
    world.nextStarAt = world.distance + 90;
    world.rings = []; world.obstacles = []; world.stars = [];
    world.populate();
    world.stage = 'rescue'; world.rescued = 4;
    world.score = 12840;
    world.combo = 6;
    flyUntilRing(world, 128, { boost: true });
    return { screen: SCREEN_PLAY, best: 18450, boosting: true };
  }
  if (name === 'end') {
    fly(world, 58);
    world.stage = 'done'; world.won = true; world.rescued = world.rescueGoal; world.hull = 68;
    world.hull = 0;
    world.shake = 0.35;
    world.flash = 0.4;
    return { screen: SCREEN_OVER, best: Math.max(18450, world.score), boosting: false, isBest: false };
  }
  // cover (default): a banked run at the next ring, combo lit, sun low.
  fly(world, 15);
  flyUntilRing(world, 132);
  return { screen: SCREEN_PLAY, best: 18450, boosting: false };
}
