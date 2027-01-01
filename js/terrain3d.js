// Turns the destructible 2D mask into a soft 3D volume, chunk by chunk.
import * as THREE from 'three';
import { W, H } from './world.js';
import { PROP, SOIL } from './tracked.js';

const SPAN = 24; // Cells per chunk side.
const BLUR = 6;
export const FRONT = 17;
export const BACK = -78;

// Light grey grain: vertex colours bring the hue.
function grainTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  c.fillStyle = '#d2d2d2';
  c.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i += 1) {
    const v = 150 + Math.floor(Math.random() * 105);
    c.fillStyle = `rgba(${v},${v},${v},.5)`;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 5;
    // Draw wrapped copies so that the tile repeats without a seam.
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        c.beginPath();
        c.ellipse(x + ox, y + oy, r * 1.6, r, 0, 0, 7);
        c.fill();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

const rgb = ([r, g, b]) => new THREE.Color().setRGB(
  r / 255, g / 255, b / 255, THREE.SRGBColorSpace,
);

const NEAR = [
  [0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [5, 5], [-5, 5], [5, -5], [-5, -5],
];

export class Terrain3D {
  // kind is the mask value to sculpt: soil, or the scenery standing on it.
  constructor(world, [x0, y0, x1, y1], kind = SOIL) {
    this.world = world;
    this.kind = kind;
    const thin = kind === PROP;
    this.cell = thin ? 3 : 4;
    this.front = thin ? 12 : FRONT;
    this.back = thin ? -34 : BACK;
    this.bevel = thin ? 12 : 8;
    this.group = new THREE.Group();
    this.chunks = new Map();
    this.box = [x0, y0, x1, y1].map((v) => Math.floor(v / this.cell / SPAN));
    const grain = grainTexture();
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true, map: grain, bumpMap: grain, bumpScale: 2.2,
      roughness: 0.95,
    });
    const { soil, deep, grass } = world.theme;
    this.tones = { soil: rgb(soil), deep: rgb(deep), grass: rgb(grass) };
    for (let cy = this.box[1]; cy <= this.box[3]; cy += 1) {
      for (let cx = this.box[0]; cx <= this.box[2]; cx += 1) {
        this.build(cx, cy);
      }
    }
  }

  // Share of soil around a point, between 0 and 1.
  density(x, y) {
    const { mask } = this.world;
    const { kind } = this;
    let n = 0;
    for (let dy = -BLUR; dy <= BLUR; dy += 2) {
      const iy = Math.min(H - 1, Math.max(0, y + dy));
      for (let dx = -BLUR; dx <= BLUR; dx += 2) {
        if (mask[iy * W + x + dx] === kind) n += 1;
      }
    }
    return n / 49;
  }

  tone(x, y, out) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const { burn } = this.world;
    this.paint(x, y, ix, iy, out);
    return burn[iy * W + ix] ? out.multiplyScalar(0.5) : out;
  }

  // Scenery takes the colours of its 2D drawing.
  ink(ix, iy, out) {
    const { ink } = this.world;
    for (const [dx, dy] of NEAR) {
      const i = ((iy + dy) * W + ix + dx) * 4;
      if (ink[i + 3] > 200) {
        return out.setRGB(
          ink[i] / 255, ink[i + 1] / 255, ink[i + 2] / 255, THREE.SRGBColorSpace,
        );
      }
    }
    return out.set('#c9a27a');
  }

  paint(x, y, ix, iy, out) {
    if (this.kind === PROP) return this.ink(ix, iy, out);
    const { turf } = this.world;
    const { soil, deep, grass } = this.tones;
    const green = turf[iy * W + ix] || turf[(iy + 2) * W + ix]
      || turf[(iy + 4) * W + ix];
    const wave = Math.sin(x / 31 + Math.sin(y / 23) * 2) * 0.05;
    if (green) return out.copy(grass).multiplyScalar(0.95 + wave * 2);
    const t = Math.min(1, Math.max(0, (y - 430) / 420));
    return out.copy(soil).lerp(deep, t).multiplyScalar(1.05 + wave * 2);
  }

  // Quick look at the mask, to skip empty chunks.
  holds(ox, oy) {
    const { mask } = this.world;
    const size = SPAN * this.cell + BLUR;
    for (let y = Math.max(0, oy - BLUR); y < Math.min(H, oy + size); y += 3) {
      for (let x = Math.max(0, ox - BLUR); x < Math.min(W, ox + size); x += 3) {
        if (mask[y * W + x] === this.kind) return true;
      }
    }
    return false;
  }

  build(cx, cy) {
    const CELL = this.cell;
    const n = SPAN + 3;
    const ox = cx * SPAN * CELL;
    const oy = cy * SPAN * CELL;
    const d = new Float32Array(n * n);
    let any = false;
    for (let j = 0; j < n && this.holds(ox, oy); j += 1) {
      for (let i = 0; i < n; i += 1) {
        const v = this.density(ox + (i - 1) * CELL, oy + (j - 1) * CELL);
        d[j * n + i] = v;
        if (v > 0.5) any = true;
      }
    }
    const old = this.chunks.get(`${cx},${cy}`);
    if (!any) {
      if (old) {
        this.group.remove(old);
        old.geometry.dispose();
        this.chunks.delete(`${cx},${cy}`);
      }
      return;
    }
    const pos = [];
    const nor = [];
    const col = [];
    const uv = [];
    const tint = new THREE.Color();
    const push = (p, z, nx, ny, nz, shade) => {
      pos.push(p.x, -p.y, z);
      const len = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / len, ny / len, nz / len);
      this.tone(p.x, p.y, tint);
      col.push(tint.r * shade, tint.g * shade, tint.b * shade);
      uv.push((p.x + z * 0.6) / 150, (p.y + z * 0.8) / 150);
    };
    const node = (i, j) => {
      const k = j * n + i;
      return {
        x: ox + (i - 1) * CELL,
        y: oy + (j - 1) * CELL,
        d: d[k],
        gx: (d[k + 1] - d[k - 1]) / (2 * CELL),
        gy: (d[k + n] - d[k - n]) / (2 * CELL),
      };
    };
    const cross = (a, b) => {
      const t = (0.5 - a.d) / (b.d - a.d);
      const mix = (k) => a[k] + (b[k] - a[k]) * t;
      return {
        x: mix('x'), y: mix('y'), d: 0.5, gx: mix('gx'), gy: mix('gy'),
      };
    };
    const cap = (p) => {
      const t = Math.min(1, Math.max(0, (p.d - 0.5) * 2));
      const slope = 4 * this.bevel * (1 - t);
      push(p, this.front - this.bevel * (1 - t) ** 2, -slope * p.gx, slope * p.gy, 1, 1);
    };
    const flat = this.plates(d, n, ox, oy, push);
    for (let j = 1; j <= SPAN; j += 1) {
      for (let i = 1; i <= SPAN; i += 1) {
        if (flat.has(Math.floor((j - 1) / 4) * SPAN + Math.floor((i - 1) / 4))) continue;
        const k = j * n + i;
        const count = (d[k] > 0.5) + (d[k + 1] > 0.5)
          + (d[k + n] > 0.5) + (d[k + n + 1] > 0.5);
        if (!count) continue;
        const corner = [
          node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1),
        ];
        const shape = [];
        const exits = [];
        for (let e = 0; e < 4; e += 1) {
          const a = corner[e];
          const b = corner[(e + 1) % 4];
          if (a.d > 0.5) shape.push(a);
          if ((a.d > 0.5) !== (b.d > 0.5)) {
            const p = cross(a, b);
            p.leaves = a.d > 0.5;
            shape.push(p);
            exits.push(p);
          }
        }
        for (let t = 1; t < shape.length - 1; t += 1) {
          cap(shape[0]);
          cap(shape[t + 1]);
          cap(shape[t]);
        }
        for (let t = 0; t < exits.length; t += 1) {
          const a = exits[t];
          const b = exits[(t + 1) % exits.length];
          if (!a.leaves || !b) continue;
          this.side(push, a, b);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    const put = (name, list, size) => geometry.setAttribute(
      name, new THREE.Float32BufferAttribute(list, size),
    );
    put('position', pos, 3);
    put('normal', nor, 3);
    put('color', col, 3);
    put('uv', uv, 2);
    if (old) {
      old.geometry.dispose();
      old.geometry = geometry;
      return;
    }
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.chunks.set(`${cx},${cy}`, mesh);
    this.group.add(mesh);
  }

  // Deep inside the soil, one large plate replaces sixteen cells.
  plates(d, n, ox, oy, push) {
    const flat = new Set();
    if (this.kind === PROP) return flat;
    const { turf } = this.world;
    const size = this.cell * 4;
    for (let bj = 0; bj < SPAN / 4; bj += 1) {
      for (let bi = 0; bi < SPAN / 4; bi += 1) {
        const x = ox + bi * size;
        const y = oy + bj * size;
        let full = y > 0;
        for (let j = 0; j <= 4 && full; j += 1) {
          for (let i = 0; i <= 4 && full; i += 1) {
            full = d[(bj * 4 + 1 + j) * n + bi * 4 + 1 + i] === 1
              && !turf[(y + j * this.cell) * W + x + i * this.cell];
          }
        }
        if (!full) continue;
        flat.add(bj * SPAN + bi);
        // A hair of overlap hides the seams with the finer cells.
        const [a, b, c, e] = [
          [x - 0.3, y - 0.3], [x + size + 0.3, y - 0.3],
          [x + size + 0.3, y + size + 0.3], [x - 0.3, y + size + 0.3],
        ].map(([px, py]) => ({ x: px, y: py }));
        for (const p of [a, c, b, a, e, c]) push(p, this.front, 0, 0, 1, 1);
      }
    }
    return flat;
  }

  // Wall of the volume, from the bevel to the back.
  side(push, a, b) {
    const BACK_Z = this.back;
    const z1 = this.front - this.bevel;
    const na = [-a.gx, a.gy];
    const nb = [-b.gx, b.gy];
    // Cross product of the edge with the depth axis gives the facing.
    const facing = -(b.y - a.y) * (na[0] + nb[0]) - (b.x - a.x) * (na[1] + nb[1]);
    const [p, q, np, nq] = facing > 0 ? [b, a, nb, na] : [a, b, na, nb];
    const shade = 0.72;
    push(p, z1, ...np, 0, 1);
    push(p, BACK_Z, ...np, 0, shade);
    push(q, z1, ...nq, 0, 1);
    push(q, z1, ...nq, 0, 1);
    push(p, BACK_Z, ...np, 0, shade);
    push(q, BACK_Z, ...nq, 0, shade);
  }

  // Rebuilds the chunks touched since the last frame.
  refresh(dirty) {
    const touched = new Set();
    const edge = BLUR + this.cell * 2;
    for (const [x, y, w, h] of dirty) {
      const size = SPAN * this.cell;
      const cx1 = Math.floor((x + w + edge) / size);
      const cy1 = Math.floor((y + h + edge) / size);
      for (let cy = Math.floor((y - edge) / size); cy <= cy1; cy += 1) {
        for (let cx = Math.floor((x - edge) / size); cx <= cx1; cx += 1) {
          touched.add(`${cx},${cy}`);
        }
      }
    }
    for (const key of touched) this.build(...key.split(',').map(Number));
  }
}
