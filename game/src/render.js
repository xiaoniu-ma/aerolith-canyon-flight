// All drawing for AEROLITH: a chase view down a neon canyon at 1280x720.
// Layers, back to front: sky and sun, star field, parallax mountain ranges,
// canyon walls with strata, the river floor, rings / spires / drones / stars,
// the aircraft, particles, then the glass HUD with lit instruments.
import { VIEW, PHASES, PHASE_CYCLE, CONTROLS_TEXT } from './config.js';
import { clamp, lerp, makeRng } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

const W = VIEW.width;
const H = VIEW.height;
const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const MONO = '"SF Mono", "Cascadia Mono", Consolas, monospace';

// Fixed star field and cloud puffs, generated once so frames are stable.
const rng = makeRng(987654321);
const STARS = Array.from({ length: 220 }, () => ({
  x: rng(), y: rng() * 0.55, r: 0.6 + rng() * 1.6, tw: rng() * Math.PI * 2,
}));
const CLOUDS = Array.from({ length: 16 }, () => ({
  x: rng(), y: 0.04 + rng() * 0.26, s: 0.35 + rng() * 0.8, drift: 0.4 + rng(),
}));

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function mix(a, b, t) {
  const ca = hexRgb(a); const cb = hexRgb(b);
  return `rgb(${ca.map((v, i) => Math.round(lerp(v, cb[i], t))).join(',')})`;
}

// Blend the two sky phases around the current distance.
function palette(distance) {
  const d = ((distance % PHASE_CYCLE) + PHASE_CYCLE) % PHASE_CYCLE;
  let i = PHASES.length - 1;
  for (let k = 0; k < PHASES.length; k++) if (d >= PHASES[k].at) i = k;
  const a = PHASES[i];
  const b = PHASES[(i + 1) % PHASES.length];
  const span = ((b.at - a.at) + PHASE_CYCLE) % PHASE_CYCLE || PHASE_CYCLE;
  const t = clamp((((d - a.at) + PHASE_CYCLE) % PHASE_CYCLE) / span, 0, 1);
  const blend = clamp((t - 0.72) / 0.28, 0, 1); // hold, then cross-fade
  const out = { name: blend > 0.5 ? b.name : a.name, starAlpha: lerp(a.starAlpha, b.starAlpha, blend) };
  for (const key of ['skyTop', 'skyMid', 'skyLow', 'sun', 'wallLit', 'wallDark', 'ground', 'river']) {
    out[key] = mix(a[key], b[key], blend);
  }
  out.fog = blend > 0.5 ? b.fog : a.fog;
  return out;
}

// Perspective: z metres ahead -> screen scale and the horizon line.
function projector(world) {
  const p = world.plane;
  const horizon = H * 0.40 + p.pitch * 90 + (p.y - 0.52) * 46;
  const cx = W / 2 - p.bank * 26;
  return {
    horizon,
    cx,
    project(x, y, z) {
      const s = 300 / (z + 135);
      return {
        x: cx + (x - p.x * 0.62) * s * W * 0.46,
        y: horizon + (p.y - y) * s * H * 0.62 + s * 46,
        s,
      };
    },
  };
}

function drawSky(ctx, world, pal) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, pal.skyTop);
  grad.addColorStop(0.52, pal.skyMid);
  grad.addColorStop(1, pal.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (pal.starAlpha > 0.02) {
    for (const star of STARS) {
      const tw = 0.55 + 0.45 * Math.sin(world.time * 2.2 + star.tw);
      ctx.fillStyle = `rgba(230,242,255,${(pal.starAlpha * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(star.x * W, star.y * H, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sun low over the canyon mouth, with a halo and scanline bands.
  const sunX = W * 0.5 - world.plane.bank * 40 - world.bend(world.distance + 900) * 130;
  const sunY = H * 0.355;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 330);
  halo.addColorStop(0, 'rgba(255,220,160,0.55)');
  halo.addColorStop(0.35, 'rgba(255,150,110,0.20)');
  halo.addColorStop(1, 'rgba(255,140,100,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 340, sunY - 340, 680, 680);
  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, 74, 0, Math.PI * 2);
  ctx.clip();
  const sunGrad = ctx.createLinearGradient(0, sunY - 86, 0, sunY + 86);
  sunGrad.addColorStop(0, pal.sun);
  sunGrad.addColorStop(1, '#ff7e63');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - 74, sunY - 74, 148, 148);
  ctx.fillStyle = 'rgba(43,27,77,0.35)';
  for (let i = 0; i < 5; i++) ctx.fillRect(sunX - 74, sunY + 16 + i * 13, 148, 3 + i * 1.6);
  ctx.restore();

  // Drifting cloud banks catching the light.
  for (const cloud of CLOUDS) {
    const cx = (((cloud.x + world.time * 0.0016 * cloud.drift - world.distance * 0.000012) % 1.2) + 1.2) % 1.2 - 0.1;
    const x = cx * W;
    const y = cloud.y * H;
    const s = cloud.s;
    ctx.fillStyle = 'rgba(255,190,170,0.10)';
    for (const [dx, dy, r] of [[0, 0, 46], [42, 6, 34], [-44, 8, 30], [14, -14, 30]]) {
      ctx.beginPath();
      ctx.ellipse(x + dx * s, y + dy * s, r * s * 1.7, r * s * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(40,24,70,0.08)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14 * s, 78 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// One parallax mountain range: a seeded ridge line, snow on the high peaks.
function drawRange(ctx, world, pal, baseY, amp, colour, snow, parallax, seed) {
  const r = makeRng(seed);
  const peaks = [];
  for (let i = 0; i <= 24; i++) peaks.push(0.35 + r() * 0.75);
  // Smooth the ridge so it reads as a mountain range, not a row of pines.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < 24; i++) peaks[i] = (peaks[i - 1] + peaks[i] * 2 + peaks[i + 1]) / 4;
  }
  const shift = -world.plane.x * parallax - world.distance * parallax * 0.004;
  const ridge = peaks.map((peak, i) => ({
    x: -60 + (i / 24) * (W + 120) + (shift % 58),
    y: baseY - peak * amp,
  }));
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-60, H);
  ctx.lineTo(ridge[0].x, ridge[0].y);
  // Quadratic curves through segment midpoints: a worn, rounded ridge.
  for (let i = 1; i < ridge.length; i++) {
    const midX = (ridge[i - 1].x + ridge[i].x) / 2;
    const midY = (ridge[i - 1].y + ridge[i].y) / 2;
    ctx.quadraticCurveTo(ridge[i - 1].x, ridge[i - 1].y, midX, midY);
  }
  ctx.lineTo(W + 60, ridge[ridge.length - 1].y);
  ctx.lineTo(W + 60, H);
  ctx.closePath();
  ctx.fill();
  if (snow) {
    // Snow only on the three highest summits.
    const highest = peaks.map((peak, i) => [peak, i]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    ctx.fillStyle = 'rgba(240,248,255,0.88)';
    for (const [, i] of highest) {
      const { x, y } = ridge[i];
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 30);
      ctx.quadraticCurveTo(x - 5, y + 14, x, y + 9);
      ctx.quadraticCurveTo(x + 6, y + 15, x + 16, y + 30);
      ctx.lineTo(x + 6, y + 24);
      ctx.lineTo(x, y + 29);
      ctx.lineTo(x - 7, y + 23);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawCanyon(ctx, world, pal, proj) {
  const SEG = 26;
  const step = 26;
  const points = [];
  for (let i = SEG; i >= 0; i--) {
    const z = i * step;
    const d = world.distance + z;
    const centre = world.bend(d);
    const half = world.halfWidth(d);
    const rim = world.rimHeight(d);
    points.push({
      z,
      leftTop: proj.project(centre - half - 0.55, rim, z),
      leftBase: proj.project(centre - half, 0, z),
      rightTop: proj.project(centre + half + 0.55, rim, z),
      rightBase: proj.project(centre + half, 0, z),
      centre: proj.project(centre, 0, z),
      d,
    });
  }

  // River floor between the walls, with a glowing centre current.
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]; const b = points[i + 1];
    ctx.beginPath();
    ctx.moveTo(a.leftBase.x, a.leftBase.y);
    ctx.lineTo(a.rightBase.x, a.rightBase.y);
    ctx.lineTo(b.rightBase.x, b.rightBase.y);
    ctx.lineTo(b.leftBase.x, b.leftBase.y);
    ctx.closePath();
    ctx.fillStyle = pal.ground;
    ctx.fill();
    // Alternating lit bands rushing past sell the speed.
    if (Math.floor(a.d / 52) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,170,120,0.04)';
      ctx.fill();
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]; const b = points[i + 1];
    const wA = Math.max(1, a.centre.s * 26);
    const wB = Math.max(0.5, b.centre.s * 26);
    const grad = ctx.createLinearGradient(0, b.centre.y, 0, a.centre.y);
    grad.addColorStop(0, 'rgba(84,240,255,0)');
    grad.addColorStop(1, 'rgba(84,240,255,0.30)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(a.centre.x - wA, a.centre.y);
    ctx.lineTo(a.centre.x + wA, a.centre.y);
    ctx.lineTo(b.centre.x + wB, b.centre.y);
    ctx.lineTo(b.centre.x - wB, b.centre.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Walls: strata bands per segment, lit rim line on top.
  for (const side of ['left', 'right']) {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]; const b = points[i + 1];
      const topA = side === 'left' ? a.leftTop : a.rightTop;
      const baseA = side === 'left' ? a.leftBase : a.rightBase;
      const topB = side === 'left' ? b.leftTop : b.rightTop;
      const baseB = side === 'left' ? b.leftBase : b.rightBase;
      const bands = 6;
      // Base rock, then horizontal strata whose light depends only on the
      // band (not the segment), plus a faint per-segment facet so the wall
      // reads as folded stone rather than a checkerboard.
      const facet = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(a.d * 0.11 + (side === 'left' ? 0 : 2.1)));
      for (let band = 0; band < bands; band++) {
        const t0 = band / bands; const t1 = (band + 1) / bands;
        ctx.fillStyle = pal.wallDark;
        ctx.beginPath();
        ctx.moveTo(lerp(topA.x, baseA.x, t0), lerp(topA.y, baseA.y, t0));
        ctx.lineTo(lerp(topB.x, baseB.x, t0), lerp(topB.y, baseB.y, t0));
        ctx.lineTo(lerp(topB.x, baseB.x, t1), lerp(topB.y, baseB.y, t1));
        ctx.lineTo(lerp(topA.x, baseA.x, t1), lerp(topA.y, baseA.y, t1));
        ctx.closePath();
        ctx.fill();
        const strata = [0.78, 0.16, 0.58, 0.10, 0.42, 0.06][band];
        ctx.fillStyle = pal.wallLit;
        ctx.globalAlpha = clamp(strata + facet - band * 0.015, 0, 0.72);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // A shadowed crease where the wall meets the river.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.moveTo(lerp(topA.x, baseA.x, 0.88), lerp(topA.y, baseA.y, 0.88));
      ctx.lineTo(lerp(topB.x, baseB.x, 0.88), lerp(topB.y, baseB.y, 0.88));
      ctx.lineTo(baseB.x, baseB.y);
      ctx.lineTo(baseA.x, baseA.y);
      ctx.closePath();
      ctx.fill();
      // Fog eats the far segments.
      const fogA = clamp(1 - a.z / 620, 0, 1);
      if (fogA < 0.98) {
        ctx.fillStyle = `${pal.fog}${((1 - fogA) * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(topA.x, topA.y);
        ctx.lineTo(topB.x, topB.y);
        ctx.lineTo(baseB.x, baseB.y);
        ctx.lineTo(baseA.x, baseA.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Neon rim light tracing the canyon lip.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = side === 'left' ? 'rgba(84,240,255,0.55)' : 'rgba(255,110,199,0.50)';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    points.forEach((pt, i) => {
      const top = side === 'left' ? pt.leftTop : pt.rightTop;
      if (i === 0) ctx.moveTo(top.x, top.y); else ctx.lineTo(top.x, top.y);
    });
    ctx.stroke();
    ctx.restore();
  }
}

// The landing strip, drawn in perspective once stage 3 begins: a lit
// runway on the canyon floor with threshold bars and edge lights.
function drawLandingStrip(ctx, world, proj) {
  if (world.stage !== 'landing' || world.landingAt == null) return;
  const z0 = world.landingAt - world.distance;
  if (z0 < -40 || z0 > 1400) return;
  const c = world.bend(world.landingAt);
  const corner = (dx, z) => proj.project(c + dx, 0.02, Math.max(z, 1));
  const nearL = corner(-0.38, z0), nearR = corner(0.38, z0);
  const farL = corner(-0.38, z0 + 220), farR = corner(0.38, z0 + 220);
  ctx.save();
  ctx.fillStyle = 'rgba(18,22,38,0.92)';
  ctx.beginPath();
  ctx.moveTo(nearL.x, nearL.y); ctx.lineTo(nearR.x, nearR.y);
  ctx.lineTo(farR.x, farR.y); ctx.lineTo(farL.x, farL.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffe27a';
  ctx.lineWidth = Math.max(1.5, nearL.s * 3);
  ctx.beginPath();
  ctx.moveTo(nearL.x, nearL.y); ctx.lineTo(farL.x, farL.y);
  ctx.moveTo(nearR.x, nearR.y); ctx.lineTo(farR.x, farR.y);
  ctx.stroke();
  // Threshold bars and centreline dashes.
  ctx.fillStyle = '#fff';
  for (let i = -2; i <= 2; i++) {
    const a = corner(i * 0.13 - 0.035, z0 + 6);
    const b = corner(i * 0.13 + 0.035, z0 + 26);
    ctx.fillRect(a.x, b.y, Math.max(2, b.x - a.x), Math.max(2, a.y - b.y));
  }
  for (let z = z0 + 44; z < z0 + 210; z += 34) {
    const a = corner(-0.025, z);
    const b = corner(0.025, z + 16);
    ctx.fillRect(a.x, b.y, Math.max(2, b.x - a.x), Math.max(2, a.y - b.y));
  }
  // Edge lights, blinking in sequence toward the threshold.
  for (let z = z0; z <= z0 + 220; z += 36) {
    const on = Math.sin(world.time * 6 - z * 0.05) > 0;
    ctx.fillStyle = on ? '#54f0ff' : 'rgba(84,240,255,0.35)';
    for (const dx of [-0.44, 0.44]) {
      const pt = corner(dx, z);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1.6, pt.s * 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRing(ctx, world, proj, ring) {
  const c = proj.project(ring.x, ring.y, ring.z);
  const radius = ring.r * c.s * W * 0.27;
  if (ring.z < 20 || (ring.state !== 'open' && ring.z < 70)) return;
  if (radius < 2 || c.y < -radius || c.y > H + radius) return;
  const isNext = world.nextRing() === ring;
  const colour = ring.state === 'hit' ? '#7dffb0'
    : ring.state === 'missed' ? 'rgba(255,90,90,0.5)'
    : isNext ? '#ffd94d' : '#54f0ff';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = colour;
  ctx.shadowBlur = isNext ? 17 : 10;
  ctx.globalAlpha = clamp((ring.z - 20) / 55, 0.25, 1);
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, radius * 0.075);
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1, radius * 0.022);
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius * 0.93, 0, Math.PI * 2);
  ctx.stroke();
  // Orbiting chevrons point the way through.
  ctx.fillStyle = colour;
  for (let i = 0; i < 4; i++) {
    const a = ring.spin + (i * Math.PI) / 2;
    const x = c.x + Math.cos(a) * radius;
    const y = c.y + Math.sin(a) * radius;
    const s = clamp(radius * 0.07, 2.5, 11);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.75, s * 0.7);
    ctx.lineTo(-s * 0.75, s * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  if (isNext && ring.z > 12) {
    ctx.fillStyle = 'rgba(255,240,200,0.95)';
    ctx.font = `700 ${Math.max(11, Math.min(19, radius * 0.16))}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(ring.z)}m`, c.x, c.y - radius - 12);
  }
  ctx.restore();
}

function drawObstacle(ctx, world, proj, ob) {
  const base = proj.project(ob.x, 0, ob.z);
  const c = proj.project(ob.x, ob.y, ob.z);
  const s = c.s;
  if (s < 0.012) return;
  if (ob.kind === 'spire') {
    const wdt = ob.r * s * W * 0.9;
    const topY = c.y - ob.r * s * H * 0.5;
    const grad = ctx.createLinearGradient(c.x - wdt, 0, c.x + wdt, 0);
    grad.addColorStop(0, '#2c1c3d');
    grad.addColorStop(0.45, '#8a4a5a');
    grad.addColorStop(0.62, '#c46a5a');
    grad.addColorStop(1, '#241832');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(base.x - wdt, base.y);
    ctx.lineTo(c.x - wdt * 0.34, topY + (base.y - topY) * 0.42);
    ctx.lineTo(c.x, topY);
    ctx.lineTo(c.x + wdt * 0.42, topY + (base.y - topY) * 0.5);
    ctx.lineTo(base.x + wdt, base.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,110,0.65)';
    ctx.lineWidth = Math.max(1, s * 4);
    ctx.beginPath();
    ctx.moveTo(c.x, topY);
    ctx.lineTo(c.x + wdt * 0.42, topY + (base.y - topY) * 0.5);
    ctx.stroke();
    // Warning beacon on the tip.
    if (Math.sin(world.time * 5 + ob.phase) > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ff4d5e';
      ctx.shadowColor = '#ff4d5e';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(c.x, topY - 3, Math.max(2, s * 9), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Sentry drone: dark hull, red eye, rotor blur, under-glow.
    const r = Math.min(ob.r * s * W * 0.40, 36);
    if (ob.z < 16) return;
    const bob = Math.sin(world.time * 3 + ob.phase) * r * 0.12;
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,77,94,0.16)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.75, r * 1.15, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(200,220,255,0.35)';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dir * r * 1.05, -r * 0.42, r * 0.72, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const body = ctx.createLinearGradient(0, -r, 0, r);
    body.addColorStop(0, '#4a5878');
    body.addColorStop(0.5, '#1c2438');
    body.addColorStop(1, '#0c1120');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.86, r * 0.60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,200,255,0.5)';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.7 + 0.3 * Math.sin(world.time * 6 + ob.phase);
    ctx.fillStyle = `rgba(255,60,80,${pulse})`;
    ctx.shadowColor = '#ff3c50';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawStarPickup(ctx, world, proj, star) {
  const c = proj.project(star.x, star.y, star.z);
  const r = Math.min(30, Math.max(2, 0.085 * c.s * W * 0.46)) * (1 + 0.16 * Math.sin(world.time * 5 + star.phase));
  if (star.z < 14) return;
  if (r < 2.5) return;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(world.time * 1.6 + star.phase);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#ffd94d';
  ctx.shadowColor = '#ffbe3d';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// The aircraft, seen from behind and slightly above: swept wings, twin
// tails, lit canopy, engine flames and contrails. Banks and rolls live.
function drawPlane(ctx, world, boosting) {
  const p = world.plane;
  const cx = W / 2 + p.vx * 34;
  const cy = H * 0.685 - p.vy * 26 + Math.sin(world.time * 2.1) * 3;
  const scale = 1.14 + (p.speed - 46) * 0.0016;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-p.bank * 0.62 + p.roll);
  ctx.scale(scale, scale);

  // Contrails streaming from the wingtips.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const dir of [-1, 1]) {
    const grad = ctx.createLinearGradient(dir * 168, 26, dir * 250, 150);
    grad.addColorStop(0, 'rgba(200,240,255,0.5)');
    grad.addColorStop(1, 'rgba(200,240,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = boosting ? 7 : 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dir * 168, 26);
    ctx.quadraticCurveTo(dir * 205, 80, dir * 252, 152);
    ctx.stroke();
  }
  ctx.restore();

  // Engine flames first, behind the hull.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const dir of [-1, 1]) {
    const flicker = 0.82 + 0.28 * Math.sin(world.time * 47 + dir * 2.4);
    const len = (boosting ? 118 : 62) * flicker;
    const flame = ctx.createLinearGradient(0, 44, 0, 44 + len);
    flame.addColorStop(0, 'rgba(255,255,255,0.95)');
    flame.addColorStop(0.25, boosting ? 'rgba(120,230,255,0.9)' : 'rgba(255,190,90,0.9)');
    flame.addColorStop(0.65, boosting ? 'rgba(70,120,255,0.45)' : 'rgba(255,110,60,0.45)');
    flame.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(dir * 27 - 13, 42);
    ctx.quadraticCurveTo(dir * 27, 44 + len, dir * 27 + 13, 42);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const hull = ctx.createLinearGradient(-180, 0, 180, 0);
  hull.addColorStop(0, '#232c48');
  hull.addColorStop(0.32, '#5a6d9e');
  hull.addColorStop(0.5, '#aebfe0');
  hull.addColorStop(0.68, '#5a6d9e');
  hull.addColorStop(1, '#232c48');

  // Main swept wings with neon leading edges.
  for (const dir of [-1, 1]) {
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(dir * 18, -6);
    ctx.lineTo(dir * 176, 30);
    ctx.lineTo(dir * 182, 44);
    ctx.lineTo(dir * 96, 40);
    ctx.lineTo(dir * 30, 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,32,0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = dir < 0 ? 'rgba(255,77,94,0.9)' : 'rgba(80,255,170,0.9)';
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(dir * 22, -4);
    ctx.lineTo(dir * 174, 31);
    ctx.stroke();
    ctx.restore();
    // Wing roundel stripe.
    ctx.fillStyle = 'rgba(255,217,77,0.9)';
    ctx.beginPath();
    ctx.moveTo(dir * 118, 20);
    ctx.lineTo(dir * 140, 26);
    ctx.lineTo(dir * 140, 36);
    ctx.lineTo(dir * 118, 32);
    ctx.closePath();
    ctx.fill();
  }

  // Twin tail fins.
  for (const dir of [-1, 1]) {
    const fin = ctx.createLinearGradient(0, -58, 0, 30);
    fin.addColorStop(0, '#7d90bd');
    fin.addColorStop(1, '#2c3757');
    ctx.fillStyle = fin;
    ctx.beginPath();
    ctx.moveTo(dir * 24, 26);
    ctx.lineTo(dir * 52, -52);
    ctx.lineTo(dir * 66, -50);
    ctx.lineTo(dir * 54, 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,32,0.8)';
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(dir * 50, -44);
    ctx.lineTo(dir * 63, -43);
    ctx.lineTo(dir * 60, -26);
    ctx.lineTo(dir * 48, -27);
    ctx.closePath();
    ctx.fill();
  }

  // Fuselage: a tapered body with a spine highlight.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#2c3757');
  body.addColorStop(0.3, '#7d90bd');
  body.addColorStop(0.5, '#d7e4f7');
  body.addColorStop(0.7, '#7d90bd');
  body.addColorStop(1, '#2c3757');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.bezierCurveTo(30, -70, 44, -18, 42, 30);
  ctx.bezierCurveTo(40, 52, 22, 62, 0, 62);
  ctx.bezierCurveTo(-22, 62, -40, 52, -42, 30);
  ctx.bezierCurveTo(-44, -18, -30, -70, 0, -96);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,16,32,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Canopy glass with a sunset reflection.
  const canopy = ctx.createLinearGradient(0, -92, 0, -18);
  canopy.addColorStop(0, '#bfe9ff');
  canopy.addColorStop(0.45, '#2e7fb8');
  canopy.addColorStop(0.8, '#ff9a5c');
  canopy.addColorStop(1, '#173a5e');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.moveTo(0, -90);
  ctx.bezierCurveTo(19, -72, 24, -40, 17, -16);
  ctx.bezierCurveTo(9, -4, -9, -4, -17, -16);
  ctx.bezierCurveTo(-24, -40, -19, -72, 0, -90);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,248,255,0.85)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-7, -58, 5, 17, 0.24, 0, Math.PI * 2);
  ctx.fill();

  // Engine nozzles and intake glow.
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#141c30';
    ctx.beginPath();
    ctx.ellipse(dir * 27, 44, 15, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = boosting ? '#aee9ff' : '#ffcf8a';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(dir * 27, 44, 8.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Blinking nav lights and a tail strobe.
  const blink = Math.sin(world.time * 6) > 0.55;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, colour, on] of [
    [-180, 38, '#ff4d5e', true], [180, 38, '#50ffaa', true], [0, 58, '#ffffff', blink],
  ]) {
    if (!on) continue;
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function drawParticles(ctx, world, proj) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const pt of world.particles) {
    const c = proj.project(pt.x, pt.y, 6);
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.colour;
    ctx.shadowColor = pt.colour;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(c.x + pt.vx * 60, c.y - pt.vy * 60, pt.size * (0.5 + pt.life), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Speed streaks at the frame edges while boosting.
function drawSpeedLines(ctx, world, boosting) {
  if (!boosting) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(180,235,255,0.5)';
  ctx.lineCap = 'round';
  const r = makeRng(Math.floor(world.time * 14) + 7);
  for (let i = 0; i < 22; i++) {
    const side = r() < 0.5 ? -1 : 1;
    const x = W / 2 + side * (W * 0.30 + r() * W * 0.22);
    const y = r() * H;
    const len = 34 + r() * 70;
    // Streaks point away from the vanishing point, like rushing air.
    const angle = Math.atan2(y - H * 0.44, x - W / 2);
    ctx.lineWidth = 1.4 + r() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,30,0.58)';
  ctx.strokeStyle = 'rgba(120,220,255,0.38)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function label(ctx, text, x, y, colour = 'rgba(160,220,255,0.85)') {
  ctx.fillStyle = colour;
  ctx.font = `700 11px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(text, x, y);
}

function drawHud(ctx, world, best, screen) {
  const p = world.plane;

  // Score block, top left.
  panel(ctx, 22, 20, 276, 96);
  label(ctx, 'SCORE', 40, 44);
  ctx.fillStyle = '#fff';
  ctx.font = `800 37px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(String(Math.floor(world.score)).padStart(6, '0'), 38, 84);
  label(ctx, `BEST ${Math.floor(best)}`, 198, 44, 'rgba(255,217,77,0.9)');
  if (world.combo >= 2) {
    ctx.fillStyle = '#ffd94d';
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText(`COMBO x${world.combo}`, 198, 84);
  } else {
    label(ctx, `RINGS ${world.ringsHit}`, 198, 84);
  }

  // Compass strip, top centre: heading tape with cardinal points.
  panel(ctx, W / 2 - 190, 20, 380, 52);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(W / 2 - 182, 26, 364, 40, 8);
  ctx.clip();
  const pxPerDeg = 3.1;
  const firstTick = Math.ceil((p.heading - 70) / 5) * 5;
  for (let tick = firstTick; tick <= p.heading + 70; tick += 5) {
    const heading = ((tick % 360) + 360) % 360;
    const deg = tick - p.heading;
    const x = W / 2 + deg * pxPerDeg;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? 'rgba(255,255,255,0.9)' : 'rgba(160,220,255,0.45)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, 58);
    ctx.lineTo(x, major ? 44 : 51);
    ctx.stroke();
    if (major) {
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[heading];
      ctx.fillStyle = card ? '#ffd94d' : 'rgba(220,240,255,0.9)';
      ctx.font = `700 13px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(card || String(heading / 10).padStart(2, '0'), x, 41);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 72);
  ctx.lineTo(W / 2 + 7, 72);
  ctx.lineTo(W / 2, 60);
  ctx.closePath();
  ctx.fill();

  // Flight data, top right: altitude, speed, heading in lit readouts.
  panel(ctx, W - 300, 20, 278, 96);
  const cells = [
    ['ALT', `${world.altitudeFeet()}`, 'FT'],
    ['SPD', `${world.speedKnots()}`, 'KT'],
    ['HDG', `${String(Math.round(p.heading)).padStart(3, '0')}°`, ''],
  ];
  cells.forEach(([name, value, unit], i) => {
    const x = W - 282 + i * 92;
    label(ctx, name, x, 44);
    ctx.fillStyle = '#aef3ff';
    ctx.font = `800 30px ${MONO}`;
    ctx.fillText(value, x - 2, 82);
    if (unit) label(ctx, unit, x + 58, 82, 'rgba(160,220,255,0.6)');
  });

  // Mission objective banner, top centre under the compass (play only).
  if (screen === SCREEN_PLAY || screen === SCREEN_PAUSE) {
  panel(ctx, W / 2 - 280, 82, 560, 34, 10);
  ctx.fillStyle = '#ffe27a';
  ctx.font = `800 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(world.objective(), W / 2, 105);
  ctx.textAlign = 'left';
  const tutorial = screen === SCREEN_PLAY ? world.tutorial() : '';
  if (tutorial) {
    panel(ctx, W / 2 - 300, H - 64, 600, 40, 10);
    ctx.fillStyle = '#fff';
    ctx.font = `800 19px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(tutorial, W / 2, H - 38);
    ctx.textAlign = 'left';
  }
  }

  // Hull, boost and fuel meters, bottom left.
  panel(ctx, 22, H - 138, 268, 118);
  label(ctx, 'HULL', 40, H - 112);
  label(ctx, 'BOOST', 40, H - 78);
  label(ctx, 'FUEL', 40, H - 44);
  const meter = (x, y, w, frac, colour) => {
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), 13, 6); ctx.fill();
    ctx.restore();
  };
  meter(96, H - 124, 176, world.hull / 100,
    world.hull > 45 ? '#50ffaa' : world.hull > 22 ? '#ffd94d' : '#ff4d5e');
  meter(96, H - 90, 176, world.boost / 100, '#54c8ff');
  meter(96, H - 56, 176, world.fuel / 100,
    world.fuel > 35 ? '#ffb347' : '#ff4d5e');
  label(ctx, ['IDLE','LOW','CRUISE','FULL'][world.throttle], 96, H - 28, 'rgba(255,217,77,0.9)');
  if (world.fuel <= 25 && world.fuel > 0 && Math.sin(world.time * 7) > 0) {
    ctx.fillStyle = '#ffb347';
    ctx.font = `800 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('⚠ LOW FUEL — EASE THE THROTTLE (Q)', W / 2, 136);
    ctx.textAlign = 'left';
  }
  if (world.hull <= 25 && Math.sin(world.time * 7) > 0) {
    ctx.fillStyle = '#ff4d5e';
    ctx.font = `800 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('⚠ HULL CRITICAL', W / 2, 108);
    ctx.textAlign = 'left';
  }

  // Artificial horizon + radar, bottom right.
  panel(ctx, W - 290, H - 150, 268, 130);
  const hx = W - 222; const hy = H - 86; const hr = 44;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-p.bank * 0.8);
  ctx.fillStyle = '#2e7fb8';
  ctx.fillRect(-hr, -hr + p.pitch * 60, hr * 2, hr);
  ctx.fillStyle = '#8a5a3a';
  ctx.fillRect(-hr, p.pitch * 60, hr * 2, hr);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-hr, p.pitch * 60); ctx.lineTo(hr, p.pitch * 60); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (const off of [-22, 22]) {
    ctx.beginPath();
    ctx.moveTo(-16, p.pitch * 60 + off);
    ctx.lineTo(16, p.pitch * 60 + off);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,220,255,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - 26, hy); ctx.lineTo(hx - 8, hy); ctx.lineTo(hx, hy + 6);
  ctx.lineTo(hx + 8, hy); ctx.lineTo(hx + 26, hy);
  ctx.stroke();
  label(ctx, 'ATTITUDE', hx - 30, H - 134);

  const rx = W - 96; const ry = H - 86; const rr = 44;
  ctx.fillStyle = 'rgba(6,30,26,0.75)';
  ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(80,255,170,0.55)';
  ctx.lineWidth = 1.4;
  for (const f of [1, 0.66, 0.33]) {
    ctx.beginPath(); ctx.arc(rx, ry, rr * f, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.save();
  ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.clip();
  const sweep = world.time * 1.9;
  const sweepGrad = ctx.createConicGradient
    ? ctx.createConicGradient(sweep, rx, ry) : null;
  if (sweepGrad) {
    sweepGrad.addColorStop(0, 'rgba(80,255,170,0.35)');
    sweepGrad.addColorStop(0.18, 'rgba(80,255,170,0)');
    sweepGrad.addColorStop(1, 'rgba(80,255,170,0)');
    ctx.fillStyle = sweepGrad;
    ctx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
  }
  const blip = (x, z, colour, size) => {
    const bx = rx + clamp((x - p.x) * 0.55, -1, 1) * rr * 0.92;
    const by = ry - clamp(z / 620, 0, 1) * rr * 0.92;
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(bx, by, size, 0, Math.PI * 2); ctx.fill();
  };
  for (const ring of world.rings) if (ring.state === 'open') blip(ring.x, ring.z, '#ffd94d', 3);
  for (const ob of world.obstacles) blip(ob.x, ob.z, '#ff4d5e', 2.4);
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(rx, ry - 6); ctx.lineTo(rx - 4.5, ry + 5); ctx.lineTo(rx + 4.5, ry + 5);
  ctx.closePath(); ctx.fill();
  label(ctx, 'RADAR', rx - 18, H - 134);

  // Centre reticle and a guide arrow toward the next ring.
  ctx.save();
  ctx.strokeStyle = 'rgba(174,243,255,0.8)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.44, 17, 0, Math.PI * 2); ctx.stroke();
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + dx * 22, H * 0.44 + dy * 22);
    ctx.lineTo(W / 2 + dx * 32, H * 0.44 + dy * 32);
    ctx.stroke();
  }
  const next = world.nextRing();
  if (next) {
    const angle = Math.atan2(-(next.y - p.y) * 1.25, next.x - p.x);
    const dist = Math.hypot(next.x - p.x, (next.y - p.y) * 1.25);
    if (dist > 0.16) {
      ctx.translate(W / 2 + Math.cos(angle) * 54, H * 0.44 + Math.sin(angle) * 54);
      ctx.rotate(angle);
      ctx.fillStyle = '#ffd94d';
      ctx.shadowColor = '#ffd94d';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();

  // Event message, centre screen.
  if (world.messageTime > 0) {
    const alpha = clamp(world.messageTime / 0.5, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fff';
    ctx.font = `800 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(84,240,255,0.9)';
    ctx.shadowBlur = 16;
    ctx.fillText(world.message, W / 2, H * 0.30);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  label(ctx, `${(world.distance / 1000).toFixed(2)} KM`, 40, H - 152, 'rgba(255,255,255,0.75)');
}

function drawTitle(ctx, world, best) {
  ctx.fillStyle = 'rgba(6,8,24,0.34)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = 'rgba(255,126,71,0.85)';
  ctx.shadowBlur = 34;
  const grad = ctx.createLinearGradient(0, 120, 0, 230);
  grad.addColorStop(0, '#fff6dd');
  grad.addColorStop(0.55, '#ffd94d');
  grad.addColorStop(1, '#ff7e47');
  ctx.fillStyle = grad;
  ctx.font = `900 108px ${FONT}`;
  ctx.fillText('AEROLITH', W / 2, 218);
  ctx.restore();
  ctx.fillStyle = '#aef3ff';
  ctx.font = `700 25px ${FONT}`;
  ctx.fillText('C A N Y O N   F L I G H T', W / 2, 262);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `500 19px ${FONT}`;
  ctx.fillText('Take off. Rescue six supply pods. Land on the strip.', W / 2, 300);

  // Controls card.
  panel(ctx, W / 2 - 330, 420, 660, 176, 16);
  CONTROLS_TEXT.forEach(([key, action], i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = W / 2 - 300 + col * 162;
    const y = 458 + row * 52;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd94d';
    ctx.font = `800 16px ${MONO}`;
    ctx.fillText(key, x, y);
    ctx.fillStyle = 'rgba(230,244,255,0.9)';
    ctx.font = `500 14px ${FONT}`;
    ctx.fillText(action, x, y + 21);
  });

  const pulse = 0.72 + 0.28 * Math.sin(world.time * 4);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#fff';
  ctx.font = `800 27px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(84,240,255,0.95)';
  ctx.shadowBlur = 18;
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', W / 2, 640);
  ctx.restore();
  if (best > 0) {
    ctx.fillStyle = 'rgba(255,217,77,0.95)';
    ctx.font = `700 17px ${MONO}`;
    ctx.fillText(`BEST ${Math.floor(best)}`, W / 2, 676);
  }
  ctx.textAlign = 'left';
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6,8,24,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `900 64px ${FONT}`;
  ctx.fillText('PAUSED', W / 2, H / 2 - 16);
  ctx.fillStyle = '#aef3ff';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('P or ESC to resume · R to restart', W / 2, H / 2 + 30);
  ctx.textAlign = 'left';
}

function drawGameOver(ctx, world, best, isBest) {
  ctx.fillStyle = 'rgba(10,6,20,0.58)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = world.won ? 'rgba(255,217,77,0.85)' : 'rgba(255,77,94,0.8)';
  ctx.shadowBlur = 28;
  ctx.fillStyle = world.won ? '#ffe27a' : '#ff8a7a';
  ctx.font = `900 ${world.won ? 72 : 84}px ${FONT}`;
  ctx.fillText(world.won ? 'MISSION COMPLETE' : (world.overReason || 'AIRCRAFT DOWN'), W / 2, 196);
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.font = `800 46px ${FONT}`;
  ctx.fillText(`${Math.floor(world.score)}`, W / 2, 272);
  ctx.fillStyle = isBest ? '#ffd94d' : 'rgba(220,240,255,0.9)';
  ctx.font = `700 19px ${MONO}`;
  ctx.fillText(isBest ? '★ NEW BEST ★' : `BEST ${Math.floor(best)}`, W / 2, 306);

  panel(ctx, W / 2 - 330, 344, 660, 150, 16);
  const stats = [
    ['DISTANCE', `${(world.distance / 1000).toFixed(2)} km`],
    ['PODS', `${world.rescued} / ${world.rescueGoal}`],
    ['BEST COMBO', `x${world.bestCombo}`],
    ['TIME', `${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, '0')}`],
  ];
  stats.forEach(([name, value], i) => {
    const x = W / 2 - 248 + i * 166;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(160,220,255,0.85)';
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText(name, x, 398);
    ctx.fillStyle = '#fff';
    ctx.font = `800 32px ${FONT}`;
    ctx.fillText(value, x, 442);
  });
  const pulse = 0.72 + 0.28 * Math.sin(world.time * 4);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#fff';
  ctx.font = `800 26px ${FONT}`;
  ctx.shadowColor = 'rgba(84,240,255,0.95)';
  ctx.shadowBlur = 16;
  ctx.fillText('PRESS R OR ENTER TO FLY AGAIN', W / 2, 580);
  ctx.restore();
  ctx.textAlign = 'left';
}

// Draw one full frame. `view` carries the screen state and best score.
export function draw(ctx, world, view) {
  const pal = palette(world.distance);
  const proj = projector(world);
  ctx.save();
  if (world.shake > 0) {
    const s = world.shake * 13;
    ctx.translate(Math.sin(world.time * 71) * s, Math.cos(world.time * 83) * s * 0.7);
  }
  drawSky(ctx, world, pal);
  drawRange(ctx, world, pal, proj.horizon + 26, 190, 'rgba(74,42,96,0.75)', false, 26, 111);
  drawRange(ctx, world, pal, proj.horizon + 44, 130, 'rgba(52,30,74,0.9)', false, 48, 222);
  drawCanyon(ctx, world, pal, proj);
  drawLandingStrip(ctx, world, proj);

  // World objects far to near so nearer ones overlap correctly.
  const objects = [
    ...world.rings.map((o) => ({ z: o.z, draw: () => drawRing(ctx, world, proj, o) })),
    ...world.obstacles.map((o) => ({ z: o.z, draw: () => drawObstacle(ctx, world, proj, o) })),
    ...world.stars.map((o) => ({ z: o.z, draw: () => drawStarPickup(ctx, world, proj, o) })),
  ].sort((a, b) => b.z - a.z);
  for (const obj of objects) if (obj.z > -6) obj.draw();

  drawParticles(ctx, world, proj);
  drawPlane(ctx, world, view.boosting);
  drawSpeedLines(ctx, world, view.boosting);
  ctx.restore();

  // Vignette and damage flash above the world, below the HUD.
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,4,16,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255,60,60,${(world.flash * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (view.boosting) {
    const boostVig = ctx.createRadialGradient(W / 2, H / 2, H * 0.36, W / 2, H / 2, H * 0.9);
    boostVig.addColorStop(0, 'rgba(84,200,255,0)');
    boostVig.addColorStop(1, 'rgba(84,200,255,0.16)');
    ctx.fillStyle = boostVig;
    ctx.fillRect(0, 0, W, H);
  }

  drawHud(ctx, world, view.best, view.screen);
  if (view.screen === SCREEN_TITLE) drawTitle(ctx, world, view.best);
  else if (view.screen === SCREEN_PAUSE) drawPause(ctx);
  else if (view.screen === SCREEN_OVER) drawGameOver(ctx, world, view.best, view.isBest);
}
