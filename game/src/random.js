// Deterministic random numbers and smooth 1-D noise. The same seed always
// builds the same canyon, which is what makes the screenshot scenes exact.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Value noise over distance: canyon width, wall height and the river bend.
export function makeNoise(rng, wavelength) {
  const points = [];
  for (let i = 0; i < 256; i++) points.push(rng() * 2 - 1);
  return function noise(distance) {
    const t = distance / wavelength;
    const i = Math.floor(t);
    const f = t - i;
    const smooth = f * f * (3 - 2 * f);
    const a = points[((i % 256) + 256) % 256];
    const b = points[(((i + 1) % 256) + 256) % 256];
    return a + (b - a) * smooth;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
