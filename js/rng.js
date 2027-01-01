// Seeded randomness: the same seed always yields the same level.

const WORDS = [
  'radis', 'navet', 'poireau', 'salade', 'potiron', 'carotte', 'fenouil',
  'persil', 'panais', 'tomate', 'haricot', 'courge', 'oseille', 'basilic',
  'betterave', 'artichaut', 'roquette', 'cresson', 'ciboule', 'topinambour',
];

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

export function makeRng(text) {
  let a = hash(text);
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    pick: (list) => list[Math.floor(next() * list.length)],
  };
}

// Keep seeds URL-safe: lowercase ASCII letters, digits and hyphens.
export function cleanSeed(text) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
}

export function randomSeed() {
  const word = WORDS[Math.floor(Math.random() * WORDS.length)];
  return `${word}-${Math.floor(1000 + Math.random() * 9000)}`;
}

// 2D value noise in [-1, 1].
export function makeNoise(text) {
  const s = hash(text);
  const at = (x, y) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ s;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const noise = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = at(ix, iy);
    const b = at(ix + 1, iy);
    const c = at(ix, iy + 1);
    const d = at(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
  };
  const fbm = (x, y) => noise(x, y) * 0.6
    + noise(x * 2.1 + 17, y * 2.1 + 5) * 0.28
    + noise(x * 4.3 + 41, y * 4.3 + 29) * 0.12;
  return { noise, fbm };
}
