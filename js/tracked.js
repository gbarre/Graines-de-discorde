// Terrain that remembers what changed, so that a 3D view can follow it.
import { W, H, World } from './world.js';

export const SOIL = 1;
export const ROCK = 2;
export const PLANK = 3;
export const PROP = 4;

// Records what changes, and tells planks apart from soil.
export class TrackedWorld extends World {
  constructor(seed, level) {
    super(seed, level);
    this.dirty = [];
    this.planks = [];
    // Grass only grows where the surface was there from the start.
    this.turf = new Uint8Array(W * H);
    this.burn = new Uint8Array(W * H);
    for (let x = 0; x < W; x += 1) {
      let depth = 0;
      const limit = 8 + Math.round(Math.sin(x / 7) * 1.5 + Math.sin(x / 3.1));
      for (let y = 0; y < H; y += 1) {
        const i = y * W + x;
        depth = this.mask[i] === SOIL ? depth + 1 : 0;
        if (depth && depth <= limit) this.turf[i] = 1;
      }
    }
  }

  carve(x, y, r) {
    super.carve(x, y, r);
    // Scorch a thin ring around the crater.
    const edge = r + 9;
    const y1 = Math.min(H - 1, Math.floor(y + edge));
    for (let iy = Math.max(0, Math.ceil(y - edge)); iy <= y1; iy += 1) {
      const half = Math.sqrt(Math.max(0, edge * edge - (iy - y) ** 2));
      const from = iy * W + Math.max(0, Math.ceil(x - half));
      const to = iy * W + Math.min(W - 1, Math.floor(x + half));
      if (to >= from) this.burn.fill(1, from, to + 1);
    }
    this.dirty.push([x - edge, y - edge, edge * 2, edge * 2]);
  }

  dig(x, y, w, h) {
    for (let iy = y; iy < Math.min(H, y + h); iy += 1) {
      for (let i = iy * W + x; i < iy * W + x + w; i += 1) {
        if (this.mask[i] === PLANK) this.mask[i] = SOIL;
      }
    }
    const found = super.dig(x, y, w, h);
    if (found.soil) this.dirty.push([x, y, w, h]);
    return found;
  }

  plank(x, y, w, h) {
    const free = [];
    for (let iy = y; iy < y + h; iy += 1) {
      for (let i = iy * W + x; i < iy * W + x + w; i += 1) {
        if (!this.mask[i]) free.push(i);
      }
    }
    super.plank(x, y, w, h);
    for (const i of free) this.mask[i] = PLANK;
    this.planks.push([x, y, w, h]);
  }
}
