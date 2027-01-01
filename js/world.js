// Level generation and destructible terrain.
import { makeNoise, makeRng } from './rng.js';

export const W = 1920;
export const H = 960;
export const SEA = 890;
const CELL = 4;
const SOIL = 1;
const ROCK = 2; // never destroyed
const PROP = 4; // pots and mushrooms, destroyed like soil

export const THEMES = [
  {
    name: 'Plein midi', sky: ['#3db7e8', '#c9f1ef'], sun: '#fff6c2',
    hills: ['#a5dcd3', '#7cc3a4', '#54a67f'], fence: '#e9f7ec',
    soil: [150, 88, 50], deep: [92, 48, 34], grass: [108, 190, 48],
    edge: [52, 118, 40], water: ['#2f9fd0', '#14618f'], cloud: '#ffffff',
  },
  {
    name: 'Aurore', sky: ['#ff9f8a', '#ffe9b0'], sun: '#fffbe6',
    hills: ['#f7bfa0', '#dd9183', '#b0697a'], fence: '#ffe3cd',
    soil: [168, 92, 66], deep: [96, 44, 52], grass: [160, 186, 62],
    edge: [98, 116, 44], water: ['#e58a86', '#8f4563'], cloud: '#fff1e2',
  },
  {
    name: 'Nuit de lune', sky: ['#0c1f4a', '#3f6ea0'], sun: '#eef4ff',
    hills: ['#35608f', '#25497a', '#17325d'], fence: '#4d79a8',
    soil: [86, 76, 104], deep: [40, 36, 66], grass: [70, 150, 128],
    edge: [30, 84, 88], water: ['#2b5b94', '#0b1d45'], cloud: '#5f88b5',
  },
  {
    name: 'Automne', sky: ['#7fc4cf', '#fbe7b5'], sun: '#fff3c4',
    hills: ['#e9c987', '#d99a4e', '#b56b35'], fence: '#fff0cf',
    soil: [122, 74, 48], deep: [68, 38, 32], grass: [222, 142, 40],
    edge: [150, 78, 28], water: ['#3f97a0', '#1b5666'], cloud: '#fffaf0',
  },
  {
    name: 'Gel blanc', sky: ['#7fb2e0', '#eaf5fb'], sun: '#ffffff',
    hills: ['#c9dff0', '#a4c6e0', '#7da7c9'], fence: '#ffffff',
    soil: [112, 98, 104], deep: [62, 56, 76], grass: [240, 248, 255],
    edge: [150, 186, 214], water: ['#4f97c9', '#1f5685'], cloud: '#ffffff',
  },
];

const KINDS = ['Collines', 'Archipel', 'Galeries', 'Terrasses'];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

export class World {
  // Without a level, everything comes from the seed. A story level may bring
  // its own map: a list of terrain operations, in world pixels.
  constructor(seed, level) {
    this.seed = seed;
    const rng = makeRng(`${seed}:level`);
    this.theme = rng.pick(THEMES);
    this.kind = rng.pick(KINDS);
    this.sunX = rng.range(0.15, 0.85);
    this.back = makeNoise(`${seed}:back`);
    this.mask = new Uint8Array(W * H);
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.gates = (level?.gates || []).map((g) => ({ ...g, open: 0 }));
    if (level?.map) {
      this.theme = THEMES[level.theme];
      this.build(level.map);
      this.paint();
      this.tufts(rng);
      this.spots = [];
    } else {
      this.shape(rng);
      this.paint();
      this.props(rng);
      this.tufts(rng);
      this.spots = this.findSpots(rng);
    }
    for (const g of this.gates) this.box(g.x, g.y, g.w, g.h, ROCK);
  }

  box(x, y, w, h, value) {
    for (let iy = y; iy < Math.min(H, y + h); iy += 1) {
      this.mask.fill(value, iy * W + x, iy * W + Math.min(W, x + w));
    }
  }

  openGate(gate) {
    gate.open = 1;
    this.box(gate.x, gate.y, gate.w, gate.h, 0);
  }

  // Terrain operations: land (height line), dirt, rock, hole, blob, pit.
  build(map) {
    for (const [op, ...v] of map) {
      if (op === 'land') {
        const points = v[0];
        for (let i = 0; i < points.length - 1; i += 1) {
          const [x0, y0] = points[i];
          const [x1, y1] = points[i + 1];
          for (let x = x0; x < x1; x += 1) {
            const y = y0 + (y1 - y0) * smooth((x - x0) / (x1 - x0));
            this.box(x, Math.round(y), 1, H, SOIL);
          }
        }
      } else if (op === 'blob' || op === 'pit') {
        const [cx, cy, rx, ry] = v;
        for (let y = cy - ry; y <= cy + ry; y += 1) {
          const half = Math.round(rx * Math.sqrt(1 - ((y - cy) / ry) ** 2));
          this.box(cx - half, y, half * 2, 1, op === 'blob' ? SOIL : 0);
        }
      } else {
        this.box(...v, { dirt: SOIL, rock: ROCK, hole: 0 }[op]);
      }
    }
    this.rocky = true;
  }

  // Build a coarse density field, then threshold its interpolation.
  shape(rng) {
    const { noise, fbm } = makeNoise(`${this.seed}:shape`);
    const gw = W / CELL + 1;
    const gh = H / CELL + 1;
    const grid = new Float32Array(gw * gh);
    const count = rng.int(3, 4);
    const isles = Array.from({ length: count }, (_, i) => ({
      x: (W * (i + 0.5)) / count + rng.range(-50, 50),
      w: rng.range(190, 260),
      h: rng.range(300, 480),
    }));
    const floats = [];
    const amount = { Archipel: 3, Collines: 1, Terrasses: 2, Galeries: 0 };
    for (let i = 0; i < amount[this.kind]; i += 1) {
      floats.push({
        x: rng.range(260, W - 260),
        y: rng.range(210, 330),
        w: rng.range(90, 170),
        h: rng.range(26, 44),
      });
    }
    for (let gx = 0; gx < gw; gx += 1) {
      const x = gx * CELL;
      let top;
      if (this.kind === 'Archipel') {
        let lift = 0;
        for (const isle of isles) {
          const t = 1 - Math.abs(x - isle.x) / isle.w;
          lift = Math.max(lift, smooth(t * 1.5) * isle.h);
        }
        top = 960 - lift + 40 * fbm(x / 120, 3);
      } else if (this.kind === 'Galeries') {
        top = 400 + 130 * fbm(x / 380, 1);
      } else if (this.kind === 'Terrasses') {
        const raw = (560 + 420 * fbm(x / 430, 1)) / 95;
        const base = Math.floor(raw);
        top = (base + smooth((raw - base - 0.35) * 3.3)) * 95;
      } else {
        top = 570 + 330 * fbm(x / 420, 1);
      }
      top = clamp(top, 300, 1000);
      const border = smooth((170 - Math.min(x, W - x)) / 170);
      const warp = this.kind === 'Terrasses' ? 0.35 : 1.15;
      for (let gy = 0; gy < gh; gy += 1) {
        const y = gy * CELL;
        let d = (y - top) / 60 + warp * noise(x / 135, y / 120);
        if (this.kind === 'Galeries') {
          const tunnel = Math.abs(fbm(x / 250 + 9, y / 150)) - 0.11;
          if (y > top + 30) d = Math.min(d, tunnel * 9);
        }
        d -= border * 14;
        for (const f of floats) {
          const ex = (x - f.x) / f.w;
          const ey = (y - f.y) / (y < f.y ? f.h * 0.6 : f.h * 1.5);
          const dist = Math.sqrt(ex * ex + ey * ey);
          d = Math.max(d, (1 - dist) * 2 + 0.35 * noise(x / 40, y / 40));
        }
        grid[gy * gw + gx] = d;
      }
    }
    this.dropCrumbs(grid, gw, gh);
    for (let y = 0; y < H; y += 1) {
      const gy = Math.floor(y / CELL);
      const fy = (y % CELL) / CELL;
      for (let x = 0; x < W; x += 1) {
        const i = gy * gw + Math.floor(x / CELL);
        const fx = (x % CELL) / CELL;
        const up = grid[i] + (grid[i + 1] - grid[i]) * fx;
        const a = grid[i + gw];
        const low = a + (grid[i + gw + 1] - a) * fx;
        if (up + (low - up) * fy > 0) this.mask[y * W + x] = 1;
      }
    }
  }

  // Remove tiny floating fragments.
  dropCrumbs(grid, gw, gh) {
    const seen = new Uint8Array(grid.length);
    for (let start = 0; start < grid.length; start += 1) {
      if (seen[start] || grid[start] <= 0) continue;
      const group = [start];
      seen[start] = 1;
      for (let k = 0; k < group.length; k += 1) {
        const i = group[k];
        const x = i % gw;
        const y = (i - x) / gw;
        const near = [
          x > 0 ? i - 1 : -1,
          x < gw - 1 ? i + 1 : -1,
          y > 0 ? i - gw : -1,
          y < gh - 1 ? i + gw : -1,
        ];
        for (const n of near) {
          if (n >= 0 && !seen[n] && grid[n] > 0) {
            seen[n] = 1;
            group.push(n);
          }
        }
      }
      if (group.length < 110) for (const i of group) grid[i] = -1;
    }
  }

  paint() {
    const { noise } = makeNoise(`${this.seed}:paint`);
    const size = 256;
    const tile = new Float32Array(size * size);
    for (let i = 0; i < tile.length; i += 1) {
      const x = i % size;
      const y = Math.floor(i / size);
      // Cross-fade both edges so the tile repeats without a seam.
      const u = x / size;
      const v = y / size;
      const s = (a, b) => noise(a / 46, b / 13) * 0.7 + noise(a / 7, b / 6) * 0.4;
      const row = (b) => s(x, b) * (1 - u) + s(x - size, b) * u;
      tile[i] = row(y) * (1 - v) + row(y - size) * v;
    }
    const image = this.ctx.createImageData(W, H);
    const px = image.data;
    const { soil, deep, grass, edge } = this.theme;
    for (let x = 0; x < W; x += 1) {
      let depth = 0;
      for (let y = 0; y < H; y += 1) {
        const i = y * W + x;
        if (!this.mask[i]) {
          depth = 0;
          continue;
        }
        depth += 1;
        const n = tile[(y % size) * size + (x % size)];
        if (this.mask[i] === ROCK) {
          const tone = brick(x, y, n);
          px[i * 4] = tone * 0.94;
          px[i * 4 + 1] = tone;
          px[i * 4 + 2] = tone * 1.07;
          px[i * 4 + 3] = 255;
          continue;
        }
        const turf = 9 + n * 6;
        let c;
        let light = 1;
        if (depth < turf) {
          c = grass;
          light = depth < 3 ? 1.14 : 1;
        } else if (depth < turf + 4) {
          c = edge;
        } else {
          const t = clamp((y - 330) / 520, 0, 1);
          c = [
            soil[0] + (deep[0] - soil[0]) * t,
            soil[1] + (deep[1] - soil[1]) * t,
            soil[2] + (deep[2] - soil[2]) * t,
          ];
          light = 1 + Math.round(n * 3) * 0.055;
        }
        const below = y + 4 < H ? this.mask[i + W * 4] : 1;
        const side = x > 3 && x < W - 4
          ? this.mask[i - 3] && this.mask[i + 3] : 1;
        if (depth >= turf && (!below || !side)) light *= 0.68;
        px[i * 4] = c[0] * light;
        px[i * 4 + 1] = c[1] * light;
        px[i * 4 + 2] = c[2] * light;
        px[i * 4 + 3] = 255;
      }
    }
    this.ctx.putImageData(image, 0, 0);
    this.pebbles(makeRng(`${this.seed}:pebbles`));
    if (!this.rocky) return;
    // Keep a copy of the masonry, to lay it back over craters and pebbles.
    for (let i = 0; i < W * H; i += 1) {
      if (this.mask[i] !== ROCK) px[i * 4 + 3] = 0;
    }
    this.stone = document.createElement('canvas');
    this.stone.width = W;
    this.stone.height = H;
    this.stone.getContext('2d').putImageData(image, 0, 0);
    this.ctx.drawImage(this.stone, 0, 0);
  }

  pebbles(rng) {
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 420; i += 1) {
      const x = rng.range(0, W);
      const y = rng.range(0, H);
      const r = rng.range(2, 8);
      const turn = rng.range(-0.6, 0.6);
      if (!this.solid(x, y - r - 20)) continue;
      c.fillStyle = 'rgba(0,0,0,.22)';
      c.beginPath();
      c.ellipse(x + 1, y + 2, r * 1.4, r, turn, 0, 7);
      c.fill();
      c.fillStyle = 'rgba(255,240,220,.24)';
      c.beginPath();
      c.ellipse(x, y, r * 1.3, r * 0.85, turn, 0, 7);
      c.fill();
    }
    c.restore();
  }

  surface(x, from = 0) {
    for (let y = from; y < H; y += 1) if (this.solid(x, y)) return y;
    return H;
  }

  // Solid scenery: giant mushrooms, flower pots and garden stakes.
  props(rng) {
    const layer = document.createElement('canvas');
    layer.width = W;
    layer.height = H;
    const c = layer.getContext('2d', { willReadFrequently: true });
    const amount = rng.int(4, 6);
    this.items = []; // Kept for the 2.5D view.
    for (let i = 0; i < amount; i += 1) {
      const x = Math.round(rng.range(230, W - 230));
      const y = this.surface(x);
      const type = rng.pick(['mushroom', 'pot', 'pot', 'mushroom', 'stake']);
      const size = rng.range(0.8, 1.35);
      if (y > SEA - 60 || y < 170) continue;
      c.save();
      c.translate(x, y + 10);
      c.scale(size, size);
      const item = {
        type, x, y: y + 10, size,
      };
      this.items.push(item);
      if (type === 'mushroom') item.cap = drawMushroom(c, rng);
      else if (type === 'pot') drawPot(c);
      else drawStake(c);
      c.restore();
    }
    const px = c.getImageData(0, 0, W, H).data;
    for (let i = 0; i < W * H; i += 1) {
      if (px[i * 4 + 3] > 128 && !this.mask[i]) this.mask[i] = PROP;
    }
    this.ctx.globalCompositeOperation = 'destination-over';
    this.ctx.drawImage(layer, 0, 0);
    this.ctx.globalCompositeOperation = 'source-over';
  }

  tufts(rng) {
    const c = this.ctx;
    const { grass, edge } = this.theme;
    c.lineCap = 'round';
    for (let x = 4; x < W; x += 5) {
      const y = this.surface(x);
      const lean = rng.range(-5, 5);
      const tall = rng.range(4, 11);
      const k = rng.next();
      if (y > SEA || k < 0.3 || this.mask[y * W + x] === ROCK) continue;
      c.strokeStyle = `rgb(${k > 0.65 ? grass : edge})`;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, y + 2);
      c.quadraticCurveTo(x, y - tall / 2, x + lean, y - tall);
      c.stroke();
      if (k > 0.965) {
        c.fillStyle = '#ffffff';
        for (let p = 0; p < 5; p += 1) {
          const a = (p * Math.PI * 2) / 5;
          c.beginPath();
          c.arc(
            x + lean + Math.cos(a) * 3, y - tall + Math.sin(a) * 3, 2.2, 0, 7,
          );
          c.fill();
        }
        c.fillStyle = '#ffc928';
        c.beginPath();
        c.arc(x + lean, y - tall, 2, 0, 7);
        c.fill();
      }
    }
  }

  // Standing places with headroom, shuffled and kept apart.
  findSpots(rng) {
    const all = [];
    for (let x = 90; x < W - 90; x += 12) {
      for (let y = 60; y < SEA - 40; y += 1) {
        if (!this.solid(x, y) || this.solid(x, y - 1)) continue;
        if (y < 90) continue;
        let free = true;
        for (let k = 2; k < 46 && free; k += 4) {
          free = !this.solid(x, y - k);
        }
        const flat = this.solid(x - 9, y + 9) && this.solid(x + 9, y + 9);
        if (free && flat && !this.hit(x, y - 15, 12)) all.push({ x, y: y - 14 });
      }
    }
    for (let i = all.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng.next() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    const kept = [];
    for (const gap of [130, 90, 55, 30]) {
      for (const s of all) {
        if (kept.length >= 18) return kept;
        const ok = kept.every((k) => Math.hypot(k.x - s.x, k.y - s.y) > gap);
        if (ok) kept.push(s);
      }
    }
    return kept;
  }

  solid(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return false;
    return this.mask[iy * W + ix] !== 0;
  }

  // Does a disc touch the ground?
  hit(x, y, r) {
    for (let i = 0; i < 12; i += 1) {
      if (this.solid(x + RING[i][0] * r, y + RING[i][1] * r)) return true;
    }
    return this.solid(x, y);
  }

  // Is there something underneath, rather than a wall on the side?
  holds(x, y, r) {
    for (let i = 1; i <= 5; i += 1) {
      if (this.solid(x + RING[i][0] * r, y + RING[i][1] * r)) return true;
    }
    return false;
  }

  // Unit vector pointing out of the ground around a point.
  normal(x, y, r) {
    let nx = 0;
    let ny = 0;
    for (let dy = -r; dy <= r; dy += 3) {
      for (let dx = -r; dx <= r; dx += 3) {
        if (this.solid(x + dx, y + dy)) {
          nx -= dx;
          ny -= dy;
        }
      }
    }
    const len = Math.hypot(nx, ny);
    return len < 0.01 ? [0, -1] : [nx / len, ny / len];
  }

  stony(x, y) {
    return this.mask[Math.floor(y) * W + Math.floor(x)] === ROCK;
  }

  // Removes soil from a box and counts what was there.
  dig(x, y, w, h) {
    const found = { soil: 0, rock: 0 };
    for (let iy = y; iy < Math.min(H, y + h); iy += 1) {
      for (let i = iy * W + x; i < iy * W + x + w; i += 1) {
        if (this.mask[i] === ROCK) found.rock += 1;
        else if (this.mask[i] === SOIL) {
          found.soil += 1;
          this.mask[i] = 0;
        }
      }
    }
    this.ctx.clearRect(x, y, w, h);
    if (this.stone) this.ctx.drawImage(this.stone, x, y, w, h, x, y, w, h);
    return found;
  }

  plank(x, y, w, h) {
    this.box(x, y, w, h, SOIL);
    this.ctx.fillStyle = '#d9a75f';
    this.ctx.fillRect(x, y, w, h);
    this.ctx.fillStyle = '#8a5f30';
    this.ctx.fillRect(x, y + h - 1, w, 1);
  }

  carve(x, y, r) {
    const c = this.ctx;
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(35,16,20,.5)';
    c.beginPath();
    c.arc(x, y, r + 5, 0, 7);
    c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000';
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
    c.globalCompositeOperation = 'source-over';
    const y0 = Math.max(0, Math.ceil(y - r));
    const y1 = Math.min(H - 1, Math.floor(y + r));
    for (let iy = y0; iy <= y1; iy += 1) {
      const half = Math.sqrt(Math.max(0, r * r - (iy - y) * (iy - y)));
      const x0 = Math.max(0, Math.ceil(x - half));
      const x1 = Math.min(W - 1, Math.floor(x + half));
      for (let i = iy * W + x0; i <= iy * W + x1; i += 1) {
        if (this.mask[i] === SOIL || this.mask[i] === PROP) this.mask[i] = 0;
      }
    }
    if (this.stone) {
      const left = Math.max(0, Math.floor(x - r - 6));
      const top = Math.max(0, Math.floor(y - r - 6));
      const w = Math.min(W - left, Math.ceil(2 * r + 13));
      const h = Math.min(H - top, Math.ceil(2 * r + 13));
      if (w > 0 && h > 0) {
        c.drawImage(this.stone, left, top, w, h, left, top, w, h);
      }
    }
  }
}

const RING = Array.from({ length: 12 }, (_, i) => [
  Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6),
]);

// Grey level of a masonry wall at a given pixel.
function brick(x, y, grain) {
  const row = Math.floor(y / 26);
  const shift = x + (row % 2) * 22;
  const bx = shift % 44;
  const by = y % 26;
  if (bx < 2 || by < 2) return 74;
  const block = (Math.floor(shift / 44) * 7 + row * 13) % 5;
  const light = by < 5 || bx < 5 ? 24 : 0;
  const shade = by > 22 || bx > 40 ? -22 : 0;
  return 138 + block * 5 + light + shade + grain * 16;
}

function drawMushroom(c, rng) {
  const cap = rng.pick(['#e5484d', '#f08c2e', '#3f8fc4']);
  c.fillStyle = '#f4e6cf';
  c.beginPath();
  c.moveTo(-13, 4);
  c.quadraticCurveTo(-7, -40, -11, -80);
  c.lineTo(11, -80);
  c.quadraticCurveTo(7, -40, 15, 4);
  c.fill();
  c.fillStyle = 'rgba(120,80,60,.28)';
  c.beginPath();
  c.moveTo(3, 4);
  c.quadraticCurveTo(2, -40, 2, -80);
  c.lineTo(11, -80);
  c.quadraticCurveTo(7, -40, 15, 4);
  c.fill();
  c.fillStyle = cap;
  c.beginPath();
  c.moveTo(-54, -72);
  c.bezierCurveTo(-50, -128, 50, -128, 54, -72);
  c.quadraticCurveTo(0, -84, -54, -72);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = 'rgba(40,0,30,.2)';
  c.beginPath();
  c.ellipse(34, -66, 48, 34, 0, 0, 7);
  c.fill();
  c.fillStyle = '#fff8ea';
  for (const [x, y, r] of [[-28, -92, 7], [-4, -106, 9], [22, -92, 8], [42, -78, 5]]) {
    c.beginPath();
    c.ellipse(x, y, r, r * 0.8, 0, 0, 7);
    c.fill();
  }
  c.restore();
  return cap;
}

function drawPot(c) {
  c.fillStyle = '#d2693c';
  c.beginPath();
  c.moveTo(-34, -56);
  c.lineTo(34, -56);
  c.lineTo(25, 6);
  c.lineTo(-25, 6);
  c.fill();
  c.fillStyle = '#a94a2b';
  c.beginPath();
  c.moveTo(10, -56);
  c.lineTo(34, -56);
  c.lineTo(25, 6);
  c.lineTo(6, 6);
  c.fill();
  c.fillRect(-34, -56, 68, 5);
  c.fillStyle = '#e88254';
  c.fillRect(-40, -74, 80, 19);
  c.fillStyle = '#c05a33';
  c.fillRect(14, -74, 26, 19);
  c.fillStyle = '#f5a37a';
  c.fillRect(-40, -74, 80, 4);
}

function drawStake(c) {
  c.fillStyle = '#c99a5b';
  c.fillRect(-7, -96, 14, 102);
  c.fillStyle = '#9a6e3c';
  c.fillRect(2, -96, 5, 102);
  c.fillStyle = '#f7f0dc';
  c.beginPath();
  c.roundRect(-36, -98, 72, 36, 4);
  c.fill();
  c.fillStyle = '#e8274b';
  c.beginPath();
  c.arc(-14, -79, 9, 0, 7);
  c.fill();
  c.fillStyle = '#4c9a3a';
  c.fillRect(-17, -94, 6, 8);
  c.fillStyle = '#b9ab8a';
  c.fillRect(2, -87, 26, 4);
  c.fillRect(2, -77, 20, 4);
}
