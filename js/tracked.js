// Terrain that remembers what changed, so that a 3D view can follow it.
import { W, H, World } from './world.js';

export const SOIL = 1;
export const ROCK = 2;
export const PLANK = 3;

// Records what changes, and tells planks apart from soil.
export class TrackedWorld extends World {
  constructor(seed, level) {
    super(seed, level);
    this.dirty = [];
    this.planks = [];
    // Grass only grows where the surface was there from the start.
    this.turf = new Uint8Array(W * H);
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
