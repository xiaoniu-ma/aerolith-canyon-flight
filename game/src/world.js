// The simulation: one aircraft threading a neon canyon. Pure state and
// rules, no drawing — render.js reads this, shots.js drives it headlessly.
//
// Coordinates: x is lateral position across the canyon (-1 wall, +1 wall),
// y is height in the flyable band (0 river, 1 rim), z is metres ahead of
// the aircraft. Distance is total metres flown this run.
import { FLIGHT, SCORE } from './config.js';
import { makeRng, makeNoise, range, clamp } from './random.js';

export const EVENT_RING = 1;
export const EVENT_PERFECT = 2;
export const EVENT_HIT = 4;
export const EVENT_STAR = 8;
export const EVENT_OVER = 16;
export const EVENT_NEAR = 32;
export const EVENT_WIN = 64;

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    const rng = makeRng(this.seed * 2654435761);
    this.rng = rng;
    this.widthNoise = makeNoise(rng, 420);
    this.bendNoise = makeNoise(rng, 900);
    this.rimNoise = makeNoise(rng, 300);
    this.time = 0;
    this.distance = 0;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.ringsHit = 0;
    this.ringsMissed = 0;
    this.hull = 100;
    this.boost = 100;
    this.fuel = 100;
    this.throttle = 2; // 0 idle, 1 low, 2 cruise, 3 full
    this.throttleTimer = 0;
    this.stage = 'takeoff'; // takeoff -> rescue -> landing -> done
    this.rescued = 0;
    this.rescueGoal = 6;
    this.landingAt = null;
    this.won = false;
    this.overReason = '';
    this.shake = 0;
    this.flash = 0;
    this.message = '';
    this.messageTime = 0;
    this.plane = {
      x: 0, y: 0.52, vx: 0, vy: 0, bank: 0, pitch: 0,
      speed: FLIGHT.baseSpeed, roll: 0, rolling: 0, heading: 42,
    };
    this.rings = [];
    this.obstacles = [];
    this.stars = [];
    this.particles = [];
    this.nextRingAt = 260;
    this.nextObstacleAt = 420;
    this.nextStarAt = 180;
    this.populate();
  }

  // Canyon half-width at a distance: narrows as the run goes on.
  halfWidth(distance) {
    const shrink = clamp(distance / 9000, 0, 0.34);
    return 1.12 - shrink + this.widthNoise(distance) * 0.16;
  }

  bend(distance) {
    return this.bendNoise(distance) * 0.55;
  }

  rimHeight(distance) {
    return 0.92 + this.rimNoise(distance) * 0.22;
  }

  difficulty() {
    return clamp(this.distance / 6500, 0, 1);
  }

  populate() {
    const horizon = this.distance + FLIGHT.spawnAhead;
    while (this.nextRingAt < horizon) {
      const d = this.nextRingAt;
      const w = this.halfWidth(d) * 0.72;
      this.rings.push({
        z: d - this.distance,
        x: this.bend(d) + range(this.rng, -w, w) * 0.8,
        y: range(this.rng, 0.22, 0.82),
        r: range(this.rng, 0.30, 0.38) - this.difficulty() * 0.05,
        state: 'open', spin: range(this.rng, 0, Math.PI * 2),
      });
      this.nextRingAt += range(this.rng, FLIGHT.ringEvery[0], FLIGHT.ringEvery[1]);
    }
    while (this.nextObstacleAt < horizon) {
      const d = this.nextObstacleAt;
      const w = this.halfWidth(d) * 0.85;
      const kind = this.rng() < 0.55 ? 'spire' : 'drone';
      this.obstacles.push({
        z: d - this.distance,
        x: this.bend(d) + range(this.rng, -w, w),
        y: kind === 'spire' ? range(this.rng, 0.05, 0.4) : range(this.rng, 0.25, 0.85),
        r: kind === 'spire' ? range(this.rng, 0.16, 0.26) : 0.13,
        kind, phase: range(this.rng, 0, Math.PI * 2), counted: false,
      });
      const gap = range(this.rng, FLIGHT.obstacleEvery[0], FLIGHT.obstacleEvery[1]);
      this.nextObstacleAt += gap * (1 - this.difficulty() * 0.35);
    }
    while (this.nextStarAt < horizon) {
      const d = this.nextStarAt;
      const w = this.halfWidth(d) * 0.7;
      this.stars.push({
        z: d - this.distance,
        x: this.bend(d) + range(this.rng, -w, w),
        y: range(this.rng, 0.2, 0.85), taken: false,
        phase: range(this.rng, 0, Math.PI * 2),
      });
      this.nextStarAt += range(this.rng, 140, 260);
    }
  }

  burst(x, y, colour, count, speed = 1) {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = range(this.rng, 0.2, 1) * speed;
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: range(this.rng, 0.4, 1), maxLife: 1, colour,
        size: range(this.rng, 2, 5),
      });
    }
  }

  say(text) {
    this.message = text;
    this.messageTime = 1.6;
  }

  damage(amount, why) {
    if (this.plane.rolling > 0) return 0; // a barrel roll slips past harm
    this.hull = Math.max(0, this.hull - amount);
    this.combo = 0;
    this.shake = Math.min(1, this.shake + 0.7);
    this.flash = 1;
    this.say(why);
    return EVENT_HIT;
  }

  // input: { steerX, steerY, boost, brake, roll } each -1..1 / boolean.
  step(dt, input) {
    let events = 0;
    const p = this.plane;
    this.time += dt;
    if (this.messageTime > 0) this.messageTime -= dt;
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.flash = Math.max(0, this.flash - dt * 2.4);

    // Throttle (E/Q) trades speed against fuel; boost burns both meters.
    this.throttleTimer -= dt;
    if (input.throttle && this.throttleTimer <= 0) {
      this.throttle = clamp(this.throttle + input.throttle, 0, 3);
      this.throttleTimer = 0.28;
      this.say(['THROTTLE IDLE','THROTTLE LOW','THROTTLE CRUISE','THROTTLE FULL'][this.throttle]);
    }
    const wantBoost = input.boost && this.boost > 1 && this.fuel > 0;
    if (wantBoost) this.boost = Math.max(0, this.boost - dt * 26);
    else this.boost = Math.min(100, this.boost + dt * 7);
    this.fuel = Math.max(0, this.fuel - dt * (0.35 + this.throttle * 0.32 + (wantBoost ? 2.4 : 0)));
    const throttleSpeed = [24, 36, FLIGHT.baseSpeed, 62][this.throttle];
    const targetSpeed = this.fuel <= 0 ? 17
      : wantBoost ? FLIGHT.boostSpeed
      : input.brake ? FLIGHT.brakeSpeed
      : throttleSpeed + this.difficulty() * 8;
    p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 1.6);

    // Steering with inertia; bank and pitch follow the stick for the view.
    const authority = 1 - this.difficulty() * 0.12;
    p.vx += (input.steerX * FLIGHT.lateralSpeed * authority - p.vx) * Math.min(1, dt * 5);
    p.vy += (input.steerY * FLIGHT.climbSpeed - p.vy) * Math.min(1, dt * 5);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.bank += (clamp(p.vx * 0.85, -1.15, 1.15) - p.bank) * Math.min(1, dt * 6);
    p.pitch += (clamp(p.vy * 0.55, -0.5, 0.5) - p.pitch) * Math.min(1, dt * 6);
    p.heading = (42 + this.bend(this.distance) * 38 + p.vx * 9 + 360) % 360;

    if (input.roll && p.rolling <= 0 && this.boost >= 18) {
      p.rolling = 0.72;
      this.boost -= 18;
    }
    if (p.rolling > 0) {
      p.rolling -= dt;
      p.roll = (1 - Math.max(0, p.rolling) / 0.72) * Math.PI * 2;
      if (p.rolling <= 0) p.roll = 0;
    }

    const travel = p.speed * dt;
    this.distance += travel;
    this.score += travel / SCORE.distancePerPoint;

    // Walls, river and rim.
    const wall = this.halfWidth(this.distance) + this.bend(this.distance) * 0;
    const centre = this.bend(this.distance);
    if (p.x < centre - wall + 0.12) {
      p.x = centre - wall + 0.12;
      if (p.vx < -0.55) events |= this.damage(9, 'WALL SCRAPE');
      p.vx = Math.abs(p.vx) * 0.35;
    }
    if (p.x > centre + wall - 0.12) {
      p.x = centre + wall - 0.12;
      if (p.vx > 0.55) events |= this.damage(9, 'WALL SCRAPE');
      p.vx = -Math.abs(p.vx) * 0.35;
    }
    if (p.y < 0.07) {
      p.y = 0.07;
      if (p.vy < -0.4) events |= this.damage(12, 'RIVER STRIKE');
      p.vy = Math.abs(p.vy) * 0.4;
    }
    if (p.y > 1.02) { p.y = 1.02; p.vy = Math.min(p.vy, 0); }

    this.populate();

    // Rings: judged as they cross the aircraft's plane.
    for (const ring of this.rings) {
      const before = ring.z;
      ring.z -= travel;
      ring.spin += dt * 0.9;
      if (ring.state === 'open' && before > 0 && ring.z <= 0) {
        const dx = p.x - ring.x;
        const dy = (p.y - ring.y) * 1.25;
        const dist = Math.hypot(dx, dy);
        if (dist < ring.r) {
          const perfect = dist < ring.r * 0.38;
          ring.state = 'hit';
          this.ringsHit++;
          this.combo++;
          this.bestCombo = Math.max(this.bestCombo, this.combo);
          const mult = 1 + Math.min(this.combo - 1, 9) * 0.25;
          const gained = Math.round((perfect ? SCORE.perfectRing : SCORE.ring) * mult);
          this.score += gained;
          this.boost = Math.min(100, this.boost + 22);
          this.fuel = Math.min(100, this.fuel + 3);
          this.hull = Math.min(100, this.hull + (perfect ? 4 : 1.5));
          this.say(perfect ? `PERFECT +${gained}` : `RING +${gained}`);
          this.burst(p.x, p.y, perfect ? '#ffe27a' : '#54f0ff', perfect ? 42 : 26, 1.2);
          events |= perfect ? EVENT_PERFECT : EVENT_RING;
        } else {
          ring.state = 'missed';
          this.ringsMissed++;
          if (this.combo >= 3) this.say('COMBO LOST');
          this.combo = 0;
        }
      }
    }
    this.rings = this.rings.filter((r) => r.z > -30);

    for (const ob of this.obstacles) {
      const before = ob.z;
      ob.z -= travel;
      if (ob.kind === 'drone') ob.x += Math.sin(this.time * 1.7 + ob.phase) * dt * 0.14;
      if (!ob.counted && before > 0 && ob.z <= 0) {
        ob.counted = true;
        const dx = p.x - ob.x;
        const dy = (p.y - ob.y) * 1.25;
        const dist = Math.hypot(dx, dy);
        if (dist < ob.r + 0.10) {
          events |= this.damage(ob.kind === 'spire' ? 22 : 16,
            ob.kind === 'spire' ? 'SPIRE IMPACT' : 'DRONE COLLISION');
          this.burst(p.x, p.y, '#ff7a5c', 34, 1.4);
        } else if (dist < ob.r + 0.34) {
          this.score += SCORE.nearMiss;
          this.say(`NEAR MISS +${SCORE.nearMiss}`);
          events |= EVENT_NEAR;
        }
      }
    }
    this.obstacles = this.obstacles.filter((o) => o.z > -30);

    for (const star of this.stars) {
      const before = star.z;
      star.z -= travel;
      if (!star.taken && before > 0 && star.z <= 0 &&
          Math.hypot(p.x - star.x, (p.y - star.y) * 1.25) < 0.22) {
        star.taken = true;
        this.score += SCORE.star;
        this.boost = Math.min(100, this.boost + 14);
        this.fuel = Math.min(100, this.fuel + 6);
        if (this.stage === 'rescue') {
          this.rescued++;
          this.say(`POD RESCUED ${this.rescued}/${this.rescueGoal} +${SCORE.star}`);
        } else this.say(`SUPPLY POD +${SCORE.star}`);
        this.burst(p.x, p.y, '#ffd98a', 18, 0.8);
        events |= EVENT_STAR;
      }
    }
    this.stars = this.stars.filter((s) => s.z > -20 && !s.taken);

    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy -= dt * 0.55;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    // Mission stages: takeoff, rescue pods, then land on the strip.
    if (this.stage === 'takeoff' && this.distance > 520) {
      this.stage = 'rescue';
      this.say(`RESCUE ${this.rescueGoal} SUPPLY PODS`);
    } else if (this.stage === 'rescue' && this.rescued >= this.rescueGoal) {
      this.stage = 'landing';
      this.landingAt = this.distance + 1150;
      this.say('PODS SECURE — LAND ON THE STRIP');
    } else if (this.stage === 'landing' && this.distance >= this.landingAt) {
      const centre = this.bend(this.distance);
      if (Math.abs(p.x - centre) < 0.38 && p.y < 0.45 && p.speed < 54) {
        this.stage = 'done';
        this.won = true;
        const bonus = Math.round(3000 + this.hull * 20 + this.fuel * 15);
        this.score += bonus;
        this.say(`TOUCHDOWN +${bonus}`);
        this.burst(p.x, p.y, '#ffe27a', 60, 1.5);
        events |= EVENT_WIN;
      } else {
        this.landingAt = this.distance + 950;
        this.fuel = Math.max(0, this.fuel - 8);
        this.say('MISSED STRIP — GO AROUND');
      }
    }
    if (this.fuel <= 0 && !this.won) {
      this.hull = Math.max(0, this.hull - dt * 5);
      if (!this.overReason) { this.overReason = 'OUT OF FUEL'; this.say('OUT OF FUEL'); }
    }
    if (this.hull <= 0) {
      if (!this.overReason) this.overReason = 'AIRCRAFT DOWN';
      events |= EVENT_OVER;
    }
    return events;
  }

  objective() {
    if (this.stage === 'takeoff') return 'STAGE 1 · TAKEOFF — CLIMB THROUGH THE RINGS';
    if (this.stage === 'rescue') return `STAGE 2 · RESCUE PODS ${this.rescued}/${this.rescueGoal}`;
    if (this.stage === 'landing') {
      const left = Math.max(0, Math.round(this.landingAt - this.distance));
      return `STAGE 3 · LANDING STRIP ${left}M — CENTRE, LOW, SLOW`;
    }
    return 'MISSION COMPLETE';
  }

  tutorial() {
    if (this.time < 4) return 'WASD / ARROWS / DRAG TO STEER';
    if (this.time < 8) return 'GOLD RING IS NEXT — FOLLOW THE ARROW';
    if (this.time < 12) return 'E/Q THROTTLE · SHIFT BOOST BURNS FUEL';
    if (this.time < 15) return 'RESCUE 6 PODS, THEN LAND ON THE STRIP';
    return '';
  }

  nextRing() {
    return this.rings.find((r) => r.state === 'open' && r.z > 0) || null;
  }

  altitudeFeet() {
    return Math.round(420 + this.plane.y * 2380);
  }

  speedKnots() {
    return Math.round(this.plane.speed * 3.9);
  }
}
