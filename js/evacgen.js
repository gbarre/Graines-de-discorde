// Level generator for the evacuation mode. A level is a stack of floors,
// walked from side to side, with one obstacle per slot. A robot then plays
// it: only levels it can finish without a loss are kept.
import { makeRng } from './rng.js';
import { World } from './world.js';
import { G } from './game.js';
import { assign, evacStep, startEvac } from './evac.js';
import { quietly } from './audio.js';

const STEP = 130; // Between floors: a harmless drop.
const LEAP = 200; // A deadly drop, unless gliding.
const SLAB = 40;
const JOBS = {
  wall: ['foreur'], gate: ['grimpeur'], weeds: ['plante', 'pont'],
  gap: ['plante', 'pont'], dig: ['pioche'], edge: [], leap: ['pioche'],
};

export const LEVELS_OF = [
  { name: 'Tranquille', floors: [2, 2], slots: [1, 1], spare: 2 },
  { name: 'Corsé', floors: [3, 3], slots: [1, 1], spare: 1 },
  { name: 'Ardu', floors: [3, 4], slots: [1, 2], spare: 1 },
  { name: 'Infernal', floors: [4, 5], slots: [1, 2], spare: 0 },
];

// Picks the floors, their exits and their obstacles.
function plan(rng, rank) {
  const rule = LEVELS_OF[rank];
  const count = rng.int(...rule.floors);
  const leapAt = count < 5 && rng.next() < 0.22 ? rng.int(0, count - 2) : -1;
  const floors = [];
  let y = 330;
  let previous = '';
  for (let i = 0; i < count; i += 1) {
    const last = i === count - 1;
    const kinds = ['wall', 'gate', last ? 'gap' : 'weeds'];
    const slots = Array.from({ length: rng.int(...rule.slots) }, () => {
      const choice = kinds.filter((k) => k !== previous);
      previous = rng.pick(choice);
      return previous;
    });
    let exit = rng.next() < 0.62 ? 'dig' : 'edge';
    if (i === leapAt) exit = 'leap';
    if (last) exit = 'end';
    floors.push({ y, slots, exit });
    y += exit === 'leap' ? LEAP : STEP;
  }
  return floors;
}

function build(seed, rank, attempt) {
  const rng = makeRng(`${seed}:evac:${rank}:${attempt}`);
  const floors = plan(rng, rank);
  const widest = Math.max(...floors.map((f) => f.slots.length));
  const width = 230 + widest * 170 + rng.int(0, 4) * 15;
  const left = 500;
  const right = left + width;
  const bottom = floors[floors.length - 1].y;
  const map = [
    ['rock', left - 20, 200, 20, bottom + SLAB - 200],
    ['rock', right, 200, 20, bottom + SLAB - 200],
    // Lips that keep climbers inside.
    ['rock', left, 200, 14, 12], ['rock', right - 14, 200, 14, 12],
  ];
  const level = {
    weeds: [], bells: [], gates: [], tasks: [], roles: {},
  };
  let dir = rng.next() < 0.5 ? 1 : -1;
  const first = dir;
  // Boxes are given along the walking direction, then mirrored if needed.
  const put = (kind, at, y, w, h) => {
    map.push([kind, dir > 0 ? left + at : right - at - w, y, w, h]);
  };
  const place = (at) => (dir > 0 ? left + at : right - at);
  floors.forEach((floor, i) => {
    const { y } = floor;
    const room = i ? y - floors[i - 1].y - SLAB : 100;
    map.push(['dirt', left, y, width, SLAB], ['rock', left, y + 26, width, 14]);
    const span = (width - 230) / floor.slots.length;
    floor.slots.forEach((kind, k) => {
      const from = 105 + k * span + rng.int(0, Math.floor((span - 165) / 5)) * 5;
      const task = { kind, y, dir };
      if (kind === 'wall') {
        const at = from + 50;
        put('dirt', at, y - room, rng.int(4, 8) * 10, room);
        task.x = place(at);
      } else if (kind === 'gate') {
        const at = from + 45;
        put('rock', at, y - 64, 24, 24);
        const x = dir > 0 ? left + at : right - at - 24;
        level.gates.push({ x, y: y - 40, w: 24, h: 40 });
        level.bells.push([place(at + 84), y - 14, level.gates.length - 1]);
        task.x = place(at);
      } else {
        const at = from + 48;
        const w = 30 + rng.int(0, 2) * 6;
        const x = dir > 0 ? left + at : right - at - w;
        if (kind === 'gap') map.push(['hole', x, y, w, SLAB]);
        else level.weeds.push([x, y, w]);
        // A kerb keeps sprouts on the far side from walking back into it.
        put('rock', at + w + 4, y - 18, 8, 18);
        task.x = place(at);
      }
      level.tasks.push(task);
    });
    if (floor.exit === 'edge') {
      put('hole', width - 62, y, 62, SLAB);
      put('rock', width - 14, y + SLAB - 12, 14, 12);
    } else if (floor.exit !== 'end') {
      // The only stretch without masonry underneath.
      put('dirt', width - 95, y, 90, SLAB);
      level.tasks.push({ kind: floor.exit, y, dir, x: place(width - 50) });
    }
    if (i < floors.length - 1) dir = -dir;
  });
  const exitX = place(width - 35);
  const leap = floors.some((f) => f.exit === 'leap');
  const total = leap ? 6 : 8 + rank * 2;
  for (const { kind } of level.tasks) {
    for (const id of JOBS[kind]) level.roles[id] = (level.roles[id] || 0) + 1;
  }
  if (leap) level.roles.planeur = total;
  const par = Object.values(level.roles).reduce((a, b) => a + b, 0);
  for (let i = 0; i < LEVELS_OF[rank].spare; i += 1) {
    const id = rng.pick(['pioche', 'foreur', 'plante', 'pont', 'grimpeur']);
    level.roles[id] = (level.roles[id] || 0) + 1;
  }
  return {
    ...level,
    map,
    puzzle: true,
    goal: 'reach',
    gap: 70,
    total,
    need: total - (leap ? 1 : 2),
    par,
    theme: rng.int(0, 4),
    hatch: [first > 0 ? left + 45 : right - 45, 240, first],
    exit: [exitX, bottom],
    view: [left - 40, 150, right + 40, bottom + 110],
    hint: 'Avancez étage par étage. Figez le temps dès qu’une pousse approche '
      + 'd’un obstacle : un planté vous laissera tout le loisir de réfléchir.',
  };
}

/* ---------- The robot ---------- */

const ahead = (s, t) => (t.x - s.x) * t.dir;
const free = (s, t) => s.state === 'walk' && !s.next && Math.abs(s.y - t.y) < 4;

const SOLVE = {
  wall(t, list) {
    const s = list.find((o) => free(o, t) && o.dir === t.dir
      && ahead(o, t) > 9 && ahead(o, t) < 60);
    if (s) t.done = s.drill || !assign(s, 'foreur');
  },
  gate(t, list) {
    const s = list.find((o) => free(o, t) && o.dir === t.dir
      && ahead(o, t) > 9 && ahead(o, t) < 60);
    if (!s) return;
    t.done = list.some((o) => o.climb && Math.abs(o.y - t.y) < 70)
      || !assign(s, 'grimpeur');
  },
  weeds(t, list) {
    if (!t.guard) {
      const s = list.find((o) => free(o, t) && o.dir === t.dir
        && ahead(o, t) > 2 && ahead(o, t) < 13);
      if (s && !assign(s, 'plante')) t.guard = s;
    } else if (!t.maker) {
      const s = list.find((o) => free(o, t) && o.dir === t.dir
        && ahead(o, t) > 20 && ahead(o, t) < 34);
      if (s && !assign(s, 'pont')) t.maker = s;
    } else if (t.maker.state !== 'pont') {
      assign(t.guard, 'plante');
      t.done = true;
    }
  },
  dig(t, list) {
    const s = list.find((o) => free(o, t) && Math.abs(ahead(o, t)) < 3);
    if (s) t.done = !assign(s, 'pioche');
  },
  leap(t, list) {
    const here = list.filter((o) => Math.abs(o.y - t.y) < 4);
    for (const s of here) if (!s.glide) assign(s, 'planeur');
    const all = list.length + G.evac.saved === G.evac.level.total;
    if (all && list.every((s) => s.glide)) SOLVE.dig(t, list);
  },
};
SOLVE.gap = SOLVE.weeds;

export function robot(level) {
  return quietly(() => {
    startEvac(new World('robot', level), level);
    const e = G.evac;
    const tasks = level.tasks.map((t) => ({ ...t }));
    while (!e.done && !e.lost && e.tick < 16000) {
      evacStep();
      for (const t of tasks) if (!t.done) SOLVE[t.kind](t, e.list);
    }
    return { ok: e.saved === level.total, used: e.used, ticks: e.tick };
  });
}

/* ---------- Public entry points ---------- */

function dress(level, name) {
  return {
    ...level,
    name,
    rules: [
      `Mettre ${level.need} pousses à l’abri`,
      `Sauver les ${level.total} pousses`,
      `${level.par} ${level.par > 1 ? 'métiers donnés' : 'métier donné'} au plus`,
    ],
  };
}

// Searches the first playable level of a seed.
export function generate(seed, rank) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const level = build(seed, rank, attempt);
    if (level.tasks.length > rank) {
      const result = robot(level);
      if (result.ok) {
        level.par = Math.min(level.par, result.used);
        return { ...dress(level, seed), attempt, ticks: result.ticks };
      }
    }
  }
  return null;
}

// A level already checked: only its recipe is stored.
export function rebuild([name, seed, rank, attempt, par]) {
  return { ...dress({ ...build(seed, rank, attempt), par }, name), id: seed };
}
