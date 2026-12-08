// Neon Rooftop Derby — shared constants and tiny math helpers.
// The whole match lives in a fixed 1280x720 logical space; CSS scales it.

export const W = 1280;
export const H = 720;

// Pitch rectangle (the white lines). Goals sit just outside each short side.
export const PITCH = { x: 118, y: 118, w: 1044, h: 500 };
export const GOAL = { depth: 34, halfMouth: 62 }; // mouth spans centre ±62px

export const MATCH_SECONDS = 120;      // real seconds for a full match
export const MATCH_MINUTES = 90;       // shown on the clock as 0'..90'
export const TEAM_SIZE = 5;            // keeper + 4 outfield, both sides

export const TEAMS = [
  {
    id: 0, name: 'Harbor Teal', short: 'TEAL', dir: 1,
    kit: '#17c3b2', kitDark: '#0b7f74', trim: '#eafffb', skin: ['#f2c49b', '#c68642', '#8d5524', '#ffdbac', '#a0663a'],
    hair: ['#1d1d22', '#4a2c17', '#101010', '#6b4423', '#2b2b2b'],
  },
  {
    id: 1, name: 'Sunset Coral', short: 'CORAL', dir: -1,
    kit: '#ff6b5a', kitDark: '#c63d2d', trim: '#fff3e6', skin: ['#ffdbac', '#8d5524', '#f2c49b', '#a0663a', '#c68642'],
    hair: ['#101010', '#1d1d22', '#3a2410', '#141414', '#54331a'],
  },
];

// Formation homes as fractions of the pitch, from each team's own goal.
// Index 0 is the keeper. dir flips x for the right-hand team.
export const FORMATION = [
  { fx: 0.035, fy: 0.50, role: 'GK' },
  { fx: 0.20, fy: 0.24, role: 'DF' },
  { fx: 0.20, fy: 0.76, role: 'DF' },
  { fx: 0.38, fy: 0.50, role: 'MF' },
  { fx: 0.46, fy: 0.34, role: 'FW' },
];

export const PLAYER_NAMES = [
  ['Moss', 'Pico', 'Vale', 'Junie', 'Orin'],
  ['Sable', 'Rook', 'Tamsin', 'Bex', 'Cato'],
];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const len = (x, y) => Math.hypot(x, y);

export function norm(x, y) {
  const d = Math.hypot(x, y);
  return d < 0.0001 ? { x: 0, y: 0 } : { x: x / d, y: y / d };
}

// Deterministic RNG so screenshot staging and crowd placement are stable.
export function makeRng(seed = 20261208) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const pitchX = (fx) => PITCH.x + fx * PITCH.w;
export const pitchY = (fy) => PITCH.y + fy * PITCH.h;
export const centre = () => ({ x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 });
