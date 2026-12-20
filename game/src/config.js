// AEROLITH — shared tuning: view size, flight model, scoring and the four
// sky phases the canyon cycles through as the run gets longer.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const FLIGHT = {
  lateralSpeed: 1.55,      // canyon-widths per second at full stick
  climbSpeed: 0.85,        // altitude-band per second at full stick
  baseSpeed: 46,           // metres per second, cruising
  boostSpeed: 82,          // metres per second, Shift held
  brakeSpeed: 30,          // metres per second, Ctrl / S-brake held
  spawnAhead: 620,         // metres of canyon kept populated ahead
  ringEvery: [135, 195],    // metres between target rings (min, max)
  obstacleEvery: [70, 130],
};

export const SCORE = {
  ring: 250,
  perfectRing: 500,        // through the middle third of the ring
  nearMiss: 75,
  star: 100,
  distancePerPoint: 25,    // 1 point per this many metres flown
};

// Sky phases keyed by distance; render.js blends between neighbours so a
// long run slides from sunset into night and back to dawn.
export const PHASES = [
  { name: 'SUNSET', at: 0,     skyTop: '#2b1b4d', skyMid: '#8a2d63', skyLow: '#ff7e47', sun: '#ffd98a', fog: 'rgba(255,140,90,', wallLit: '#8a4a3a', wallDark: '#4a2438', ground: '#3a2340', river: '#ff9a5c', starAlpha: 0.15 },
  { name: 'DUSK',   at: 2600,  skyTop: '#141233', skyMid: '#4a2a6d', skyLow: '#c64b6d', sun: '#ffb37a', fog: 'rgba(150,90,140,', wallLit: '#5d3550', wallDark: '#2c1c3d', ground: '#241a38', river: '#e06a8a', starAlpha: 0.55 },
  { name: 'NIGHT',  at: 5200,  skyTop: '#050816', skyMid: '#101c3f', skyLow: '#274b73', sun: '#e8f2ff', fog: 'rgba(70,110,170,', wallLit: '#33456b', wallDark: '#141d33', ground: '#0d1526', river: '#3fd2ff', starAlpha: 1 },
  { name: 'DAWN',   at: 7800,  skyTop: '#27406e', skyMid: '#7a5a8f', skyLow: '#ffb37a', sun: '#fff0c0', fog: 'rgba(255,180,130,', wallLit: '#7a4a4d', wallDark: '#38263f', ground: '#2c2038', river: '#ffc46b', starAlpha: 0.25 },
];
export const PHASE_CYCLE = 10400; // metres for a full day cycle

export const CONTROLS_TEXT = [
  ['← → ↑ ↓ / WASD', 'steer'],
  ['MOUSE / DRAG', 'steer'],
  ['E / Q', 'throttle up/down'],
  ['2-FINGER SWIPE', 'throttle (touch)'],
  ['SHIFT', 'boost'],
  ['SPACE', 'barrel roll'],
  ['P / ESC', 'pause'],
  ['R', 'restart'],
  ['M', 'mute'],
];
