// Rules, physics and turn flow. No DOM access here.
import { makeRng } from './rng.js';
import { W, SEA } from './world.js';
import { sfx } from './audio.js';

export const R = 11;
const GRAV = 0.18;
const MAX_SPEED = 13;
const SAFE_FALL = 7.4;
const SUDDEN_TURN = 20;
const TURN_TICKS = 45 * 60;

export const TEAMS = [
  {
    name: 'Radis', color: '#e8274b',
    units: ['Raymond', 'Croquette', 'Rosine', 'Piquant', 'Radija'],
  },
  {
    name: 'Navets', color: '#7a3fb0',
    units: ['Navarin', 'Nanette', 'Norbert', 'Violette', 'Navidad'],
  },
];

// mode: power = hold to charge, now = fires at once, map = pick a point.
export const WEAPONS = [
  {
    id: 'pois', name: 'Pois-roquette', ammo: Infinity, mode: 'power',
    desc: 'File droit, explose au contact. Le vent la dévie.',
  },
  {
    id: 'grenade', name: 'Grenade', ammo: Infinity, mode: 'power', fuse: true,
    desc: 'Le fruit. Rebondit, puis éclate après la mèche.',
  },
  {
    id: 'mais', name: 'Fusil à maïs', ammo: Infinity, mode: 'now',
    desc: 'Deux tirs en ligne droite, 25 dégâts chacun.',
  },
  {
    id: 'poireau', name: 'Coup de poireau', ammo: 3, mode: 'now',
    desc: 'Au corps à corps. Parfait au bord de la mare.',
  },
  {
    id: 'pasteque', name: 'Pastèque', ammo: 2, mode: 'power', fuse: true,
    desc: 'Éclate et projette six pépins explosifs.',
  },
  {
    id: 'citrouille', name: 'Citrouille piégée', ammo: 1, mode: 'now',
    desc: 'Se pose aux pieds. 4 secondes pour filer.',
  },
  {
    id: 'noix', name: 'Pluie de noix', ammo: 1, mode: 'map',
    desc: 'Cinq noix tombent du ciel. Touchez la cible.',
  },
  {
    id: 'truelle', name: 'Truelle', ammo: 3, mode: 'now', free: true,
    desc: 'Creuse un tunnel dans la visée. Ne finit pas le tour.',
  },
  {
    id: 'pissenlit', name: 'Pissenlit', ammo: 2, mode: 'now', free: true,
    desc: 'Vol plané : maintenez Saut pour monter. Ne finit pas le tour.',
  },
  {
    id: 'bouture', name: 'Bouture', ammo: 1, mode: 'map',
    desc: 'Se replante ailleurs. Touchez un endroit libre.',
  },
];
export const weaponById = (id) => WEAPONS.find((w) => w.id === id);

export const G = {
  phase: 'menu', world: null, units: [], objects: [], bells: [], crates: [], shots: [],
  fx: [], texts: [], water: SEA, wind: 0, shake: 0, clock: 0, say: null,
  input: {}, look: null,
};

const makeUnit = (team, i, x, y, extra = {}) => ({
  kind: 'unit', team, name: TEAMS[team].units[i], x, y, vx: 0, vy: 0, r: R,
  ground: false, hp: 100, shown: 100, hurt: 0, face: x < W / 2 ? 1 : -1,
  aim: 0.5, step: 0, squash: 0, ...extra,
});
const makeObject = (kind, x, y, r) => ({
  kind, x, y, vx: 0, vy: 0, r, ground: false, lit: 0,
});

// A story level sets its own units, objects, goal and ammunition.
function setLevel(level, rng) {
  const spots = G.world.spots.slice();
  const place = (who, team) => (who || []).map((w, i) => {
    const { at, ...extra } = Array.isArray(w) ? { at: w } : w;
    const s = at ? { x: at[0], y: at[1] } : spots.shift();
    extra.hp = extra.hp || 100;
    extra.shown = extra.hp;
    extra.top = extra.hp;
    return makeUnit(team, i, s.x, s.y - ((extra.r || R) - R), extra);
  });
  const us = place(level.us, 0);
  const them = place(level.them, 1);
  const stock = (list) => Object.fromEntries(
    WEAPONS.map((w) => [w.id, list?.[w.id] ?? 0]),
  );
  Object.assign(G, {
    level,
    units: [...us, ...them],
    objects: [
      ...(level.bags || []).map(([x, y]) => makeObject('barrel', x, y, 11)),
      ...(level.bugs || []).map(([x, y]) => makeObject('bug', x, y, 9)),
      ...(level.map ? [] : spots.splice(0, 3))
        .map((s) => makeObject('barrel', s.x, s.y, 11)),
    ],
    bells: (level.bells || []).map(([x, y, gate]) => ({
      x, y, gate, rung: 0,
    })),
    goal: level.seedAt ? { x: level.seedAt[0], y: level.seedAt[1] } : null,
    ammo: [stock(level.ammo), stock(level.foeAmmo)],
    side: 1, // The player always opens a story level.
    rng,
  });
  G.weapon = level.first || firstWeapon(0);
}

const firstWeapon = (side) => (
  WEAPONS.find((w) => G.ammo[side][w.id] > 0)?.id || 'pois'
);
export const isPuzzle = () => Boolean(G.level?.puzzle);
export const bugsLeft = () => G.objects.filter((o) => o.kind === 'bug').length;

export function newGame(world, options, level = null) {
  const rng = makeRng(`${world.seed}:game`);
  const spots = world.spots.slice();
  const size = Math.min(options.size, Math.floor(spots.length / 2));
  const units = [];
  for (let i = 0; i < size && !level; i += 1) {
    for (let team = 0; team < 2; team += 1) {
      const s = spots.shift();
      units.push(makeUnit(team, i, s.x, s.y));
    }
  }
  const objects = spots.splice(0, 4)
    .map((s) => makeObject('barrel', s.x, s.y, 11));
  Object.assign(G, {
    world, units, objects, bells: [], rng, level: null, goal: null,
    evac: null,
    crates: [], shots: [], fx: [], texts: [],
    water: SEA, wind: 0, shake: 0, turn: 0, side: rng.int(0, 1), phase: 'settle',
    still: 0, wait: 0, active: null, weapon: 'pois', power: 0, charging: false,
    fuse: 3, options, last: [-1, -1], fired: 0, fly: 0, dig: 0, swing: 0,
    ammo: [0, 1].map(
      () => Object.fromEntries(WEAPONS.map((w) => [w.id, w.ammo])),
    ),
    stats: [{ damage: 0, best: 0 }, { damage: 0, best: 0 }],
    winner: null, look: null, input: {}, shotTotal: 0,
    used: 0, harm: 0, rise: 0, raised: false, lost: '',
  });
  if (level) setLevel(level, rng);
}

export const alive = (team) => G.units.filter(
  (u) => u.hp > 0 && (team === undefined || u.team === team),
);
export const isCpu = () => G.options.mode === 'cpu' && G.side === 1;
const floodTurn = () => (G.level ? 36 : SUDDEN_TURN);
const note = (text) => G.say?.(text);

/* ---------- Turn flow ---------- */

function finish(winner) {
  G.phase = 'over';
  G.active = null;
  G.winner = winner;
  G.input = {};
  if (G.level && winner !== 0) sfx.ouch();
  else sfx.win();
}

// Returns the winning side when a puzzle is settled, otherwise null.
function judgePuzzle() {
  if (!alive(0).length) return 1;
  const { level } = G;
  const done = {
    bugs: () => !bugsLeft(),
    foes: () => !alive(1).length,
    reach: () => false,
  }[level.goal]();
  if (done) return 0;
  const empty = WEAPONS.every((w) => G.ammo[0][w.id] <= 0);
  const waiting = level.goal !== 'reach' || G.bells.some((b) => !b.rung);
  if (empty && waiting) {
    G.lost = 'À court de munitions';
    return 1;
  }
  return null;
}

function nextTurn() {
  const puzzle = isPuzzle();
  if (puzzle) {
    const winner = judgePuzzle();
    if (winner !== null) {
      finish(winner);
      return;
    }
  } else {
    const left = alive(0).length;
    const right = alive(1).length;
    if (!left || !right) {
      finish(left ? 0 : right ? 1 : -1);
      return;
    }
  }
  G.turn += 1;
  G.side = puzzle ? 0 : 1 - G.side;
  const list = G.units.filter((u) => u.team === G.side);
  do {
    G.last[G.side] = (G.last[G.side] + 1) % list.length;
  } while (list[G.last[G.side]].hp <= 0);
  G.active = list[G.last[G.side]];
  G.wind = G.rng.range(-1, 1);
  if (G.ammo[G.side][G.weapon] <= 0) G.weapon = firstWeapon(G.side);
  Object.assign(G, {
    phase: 'intro', wait: 70, timer: TURN_TICKS, power: 0, charging: false,
    fired: 0, fly: 0, dig: 0, look: null, shotTotal: 0,
  });
  if (puzzle) {
    G.wind = G.level.wind || 0;
    G.wait = 12;
    if (G.turn === 1) {
      // Show what matters before handing over the controls.
      G.look = G.bells[0] || G.objects.find((o) => o.kind === 'bug')
        || alive(1)[0] || G.goal;
      G.wait = 110;
    }
    return;
  }
  // Consume the same draws every turn so that the sequence stays stable.
  const roll = G.rng.next();
  const x = G.rng.range(140, W - 140);
  const what = G.rng.next();
  const which = G.rng.int(3, WEAPONS.length - 1);
  const known = !G.level || G.level.ammo[WEAPONS[which].id];
  if (roll < 0.42 && G.turn > 1) {
    G.crates.push({
      kind: 'crate', x, y: -40, vx: 0, vy: 0, r: 11, ground: false,
      chute: true, gift: what < 0.45 || !known ? 'soin' : WEAPONS[which].id,
    });
    G.look = G.crates[G.crates.length - 1];
    G.wait = 130;
  }
  if (G.turn === floodTurn()) note('La mare déborde : l’eau monte à chaque tour');
  else note(`${G.active.name} entre en jeu`);
}

function endTurn(retreat) {
  G.charging = false;
  G.power = 0;
  if (retreat) {
    G.phase = 'retreat';
    G.timer = 180;
  } else {
    G.phase = 'settle';
    G.still = 0;
  }
}

export function skipTurn() {
  if (G.phase === 'play' && !isPuzzle()) endTurn(false);
}

function settle() {
  const busy = G.shots.length
    || [...G.units, ...G.objects].some((b) => b.hp !== 0 && !b.ground)
    || G.crates.some((c) => !c.ground)
    || G.objects.some((b) => b.lit);
  G.wait += 1;
  G.still = busy && G.wait < 900 ? 0 : G.still + 1;
  if (G.still < 24) return;
  G.wait = 0;
  const wounded = alive().filter((u) => u.hurt > 0);
  if (wounded.length) {
    for (const u of wounded) {
      const loss = Math.min(u.hp, Math.round(u.hurt));
      u.hp -= Math.round(u.hurt);
      u.hurt = 0;
      if (u.hp <= 0) u.dying = true;
      u.hp = Math.max(u.hp, u.dying ? 1 : 0);
      addText(u.x, u.y - 46, `-${loss}`, TEAMS[u.team].color);
    }
    G.look = wounded[0];
    sfx.ouch();
    G.still = -36;
    return;
  }
  const dead = G.units.find((u) => u.dying);
  if (dead) {
    dead.dying = false;
    dead.hp = 0;
    G.look = { x: dead.x, y: dead.y };
    note(`${dead.name} finit en soupe`);
    leaves(dead.x, dead.y);
    explode(dead.x, dead.y, 26, 18);
    G.still = -40;
    return;
  }
  if (G.turn >= floodTurn() && !G.raised && !isPuzzle()) {
    G.raised = true;
    G.rise = 26;
    G.still = -40;
    return;
  }
  G.raised = false;
  nextTurn();
}

// Scenery only: used by modes that bring their own rules.
export function idleStep() {
  G.clock += 1;
  for (const g of G.world.gates) if (g.open) g.open = Math.min(60, g.open + 1);
  for (const b of G.bells) if (b.rung) b.rung += 1;
  stepFx();
}

/* ---------- Main step, 60 per second ---------- */

export function step() {
  G.clock += 1;
  if (G.phase === 'intro') {
    G.wait -= 1;
    if (G.wait <= 0) {
      G.phase = 'play';
      G.look = null;
    }
  } else if (G.phase === 'play' || G.phase === 'retreat') {
    control();
  } else if (G.phase === 'settle') {
    settle();
  }
  if (G.rise > 0) {
    G.rise -= 0.5;
    G.water -= 0.5;
  }
  for (const u of G.units) {
    if (u.hp <= 0) continue;
    stepBody(u);
    u.shown += Math.sign(u.hp - u.shown) * Math.min(1, Math.abs(u.hp - u.shown));
    u.squash *= 0.86;
    if (u.y > G.water + 8) drown(u);
  }
  if (G.goal) reachGoal();
  for (const g of G.world.gates) if (g.open) g.open = Math.min(60, g.open + 1);
  for (const b of G.bells) if (b.rung) b.rung += 1;
  for (const b of G.objects) {
    stepBody(b);
    if (b.y > G.water + 8) {
      b.gone = true;
      splash(b.x);
    } else if (b.lit) {
      b.lit -= 1;
      if (!b.lit) {
        b.gone = true;
        explode(b.x, b.y, 62, 48);
      }
    }
  }
  G.objects = G.objects.filter((b) => !b.gone);
  stepCrates();
  for (const s of G.shots) {
    const result = stepShot(s);
    if (result === 'boom') detonate(s);
    else if (result === 'water') splash(s.x);
    if (result) s.gone = true;
  }
  G.shots = G.shots.filter((s) => !s.gone);
  stepFx();
}

function control() {
  const u = G.active;
  const k = G.input;
  if (!u || u.hp <= 0) {
    endTurn(false);
    return;
  }
  const calm = isPuzzle();
  if (G.phase === 'retreat' || (!G.charging && !calm)) G.timer -= 1;
  if (calm && G.phase === 'retreat' && !G.shots.length) G.timer = 0;
  if (G.timer <= 0 && !G.charging) {
    endTurn(false);
    return;
  }
  if (G.phase === 'play' && u.hurt > 0 && !G.dig) {
    endTurn(false);
    return;
  }
  if (G.phase === 'play' && G.timer < 300 && G.timer % 60 === 0) sfx.tick();
  if (G.dig > 0) {
    digStep(u);
    return;
  }
  if (G.swing > 0) G.swing -= 1;
  if (G.fly > 0) {
    flyStep(u, k);
    return;
  }
  const dir = (k.right ? 1 : 0) - (k.left ? 1 : 0);
  if (dir && !G.charging && u.ground) walk(u, dir);
  if (dir && !u.ground && u.hop) {
    // Light steering in the air, enough to climb onto ledges.
    u.face = dir;
    u.vx = Math.max(-2.1, Math.min(2.1, u.vx + dir * 0.14));
  }
  if (k.jump && u.ground && !G.charging) {
    u.ground = false;
    u.hop = true;
    u.vy = -5;
    u.vx = u.face * 2.1;
    u.squash = -0.3;
    k.jump = false;
    sfx.jump();
  }
  if (G.phase !== 'play') return;
  const tilt = (k.up ? 1 : 0) - (k.down ? 1 : 0);
  if (tilt) u.aim = Math.max(-1.45, Math.min(1.5, u.aim + tilt * 0.022));
  const weapon = weaponById(G.weapon);
  const loaded = G.ammo[G.side][G.weapon] > 0;
  if (!loaded && !G.charging) {
    if (k.fire && !k.held) note('Plus de munitions');
    k.held = k.fire;
  } else if (weapon.mode === 'power') {
    if (k.fire && !G.charging && !k.held) {
      G.charging = true;
      G.power = 0;
      k.held = true;
    }
    if (G.charging) {
      G.power = Math.min(1, G.power + 1 / 75);
      if (!k.fire || G.power >= 1) launch(u, weapon);
    }
  } else if (k.fire && !k.held) {
    k.held = true;
    if (weapon.mode === 'map') note('Touchez la carte pour choisir l’endroit');
    else trigger(u, weapon);
  }
  if (!k.fire) k.held = false;
}

function reachGoal() {
  const { x, y } = G.goal;
  const u = alive(0).find((a) => Math.hypot(a.x - x, a.y - y) < 27);
  if (!u || u.dying || G.phase === 'over') return;
  sparkle(x, y);
  G.goal = null;
  finish(0);
}

function walk(u, dir) {
  const w = G.world;
  const { r } = u;
  u.face = dir;
  const nx = u.x + dir * 1.25;
  let climb = -1;
  for (let up = 0; up <= 5; up += 1) {
    if (!w.hit(nx, u.y - up, r)) {
      climb = up;
      break;
    }
  }
  if (climb < 0) return;
  u.x = nx;
  u.y -= climb;
  u.step += 0.28;
  let drop = 0;
  while (drop < 6 && !w.hit(u.x, u.y + 1, r)) {
    u.y += 1;
    drop += 1;
  }
  if (drop >= 6) {
    u.ground = false;
    u.vx = dir * 1.2;
    u.vy = 0.6;
  }
}

function flyStep(u, k) {
  G.fly -= 1;
  const dir = (k.right ? 1 : 0) - (k.left ? 1 : 0);
  if (dir) u.face = dir;
  if (k.up || k.lift) {
    u.ground = false;
    u.vy = Math.max(-3, u.vy - 0.36);
  } else {
    G.fly += u.ground ? 1 : 0;
  }
  if (!u.ground) u.vx = Math.max(-3, Math.min(3, u.vx * 0.97 + dir * 0.16));
  else if (dir) walk(u, dir);
  u.vy = Math.min(u.vy, 2.4);
  if (k.fire && !k.held) {
    G.fly = 0;
    k.held = true;
  }
  if (!k.fire) k.held = false;
  k.jump = false;
  u.glide = true;
}

function digStep(u) {
  G.dig -= 1;
  const [dx, dy] = heading(u);
  const nx = u.x + dx * 2.1;
  let ny = u.y + dy * 2.1;
  u.vx = 0;
  u.vy = 0;
  u.ground = true;
  G.world.carve(nx + dx * 3, ny + dy * 3, u.r + 5);
  // Slide over small bumps, such as a stone floor underfoot.
  for (let i = 0; i < 4 && G.world.hit(nx, ny, u.r); i += 1) ny -= 1;
  if (G.world.hit(nx, ny, u.r)) {
    // Masonry stops the trowel.
    G.dig = 0;
    u.ground = false;
    sfx.bonk();
    return;
  }
  u.x = nx;
  u.y = ny;
  if (G.dig % 6 === 0) {
    sfx.dig();
    dirt(u.x + dx * 14, u.y + dy * 14, 4);
  }
  if (!G.dig) u.ground = false;
}

export const heading = (u) => [Math.cos(u.aim) * u.face, -Math.sin(u.aim)];

/* ---------- Weapons ---------- */

function spend() {
  const weapon = weaponById(G.weapon);
  G.ammo[G.side][weapon.id] -= 1;
  if (G.side === 0) G.used += 1;
  // Free tools leave the turn open: fall back once the last one is used.
  if (weapon.free && G.ammo[G.side][weapon.id] <= 0) {
    G.weapon = firstWeapon(G.side);
  }
}

export function makeShot(id, u, power, fuse) {
  const [dx, dy] = heading(u);
  const v = 2 + power * (MAX_SPEED - 2);
  const shot = {
    id, x: u.x + dx * 15, y: u.y - 3 + dy * 15, vx: dx * v, vy: dy * v,
    r: 5, age: 0, owner: u, spin: 0,
  };
  if (id === 'pois') return { ...shot, windy: 0.055, rad: 46, dmg: 48 };
  if (id === 'grenade') {
    return { ...shot, fuse: fuse * 60, bounce: 0.5, rad: 50, dmg: 52 };
  }
  return { ...shot, fuse: fuse * 60, bounce: 0.35, r: 8, rad: 42, dmg: 32 };
}

function launch(u, weapon) {
  spend();
  G.shots.push(makeShot(weapon.id, u, G.power, G.fuse));
  sfx.launch();
  endTurn(true);
}

function trigger(u, weapon) {
  const [dx, dy] = heading(u);
  if (weapon.id === 'mais') {
    pellet(u, dx, dy);
    G.fired += 1;
    if (G.fired >= 2) endTurn(true);
  } else if (weapon.id === 'poireau') {
    spend();
    G.swing = 16;
    sfx.bonk();
    for (const t of [...alive(), ...G.objects]) {
      if (t === u) continue;
      const ox = t.x - u.x - dx * 16;
      const oy = t.y - u.y - dy * 16;
      if (Math.hypot(ox, oy) < 32) {
        t.ground = false;
        t.vx = dx * 8.5;
        t.vy = dy * 8.5 - 2;
        if (t.kind === 'unit') hurt(t, 28);
        else if (t.kind === 'bug') strike(t);
      }
    }
    for (const b of G.bells) {
      if (Math.hypot(b.x - u.x - dx * 16, b.y - u.y - dy * 16) < 32) ring(b);
    }
    endTurn(true);
  } else if (weapon.id === 'citrouille') {
    spend();
    G.shots.push({
      id: 'citrouille', x: u.x + u.face * 6, y: u.y, vx: u.face, vy: -1,
      r: 9, age: 0, owner: u, fuse: 240, bounce: 0.1, rad: 88, dmg: 80, spin: 0,
    });
    endTurn(true);
    G.timer = 240;
  } else if (weapon.id === 'truelle') {
    spend();
    G.dig = 54;
  } else if (weapon.id === 'pissenlit') {
    spend();
    G.fly = 260;
    note('Maintenez Saut pour monter, Feu pour lâcher');
  }
}

function pellet(u, dx, dy) {
  let x = u.x + dx * 13;
  let y = u.y - 3 + dy * 13;
  const from = { x, y };
  sfx.pop();
  for (let i = 0; i < 420; i += 1) {
    x += dx * 3;
    y += dy * 3;
    const foe = [...alive(), ...G.objects].find(
      (t) => t !== u && Math.hypot(t.x - x, t.y - y) < t.r + 3,
    );
    const bell = G.bells.find((b) => Math.hypot(b.x - x, b.y - y) < 15);
    if (bell) ring(bell);
    if (foe || bell || G.world.solid(x, y)) {
      if (foe) {
        foe.ground = false;
        foe.vx += dx * 3.4;
        foe.vy += dy * 3.4 - 1.6;
        if (foe.kind === 'unit') hurt(foe, 25);
        else strike(foe);
      }
      G.world.carve(x, y, 13);
      dirt(x, y, 8);
      break;
    }
  }
  G.fx.push({ type: 'trace', x: from.x, y: from.y, tx: x, ty: y, life: 9, max: 9 });
}

// A point picked on the map. Returns true when it was used.
export function pickTarget(x, y) {
  if (G.phase !== 'play' || weaponById(G.weapon).mode !== 'map') return false;
  const u = G.active;
  if (G.weapon === 'noix') {
    spend();
    for (let i = 0; i < 5; i += 1) {
      G.shots.push({
        id: 'noix', x: x + (i - 2) * 36, y: -60 - i * 34, vx: 0, vy: 3, r: 6,
        age: 0, owner: null, rad: 32, dmg: 30, spin: 0,
      });
    }
    sfx.launch();
    endTurn(true);
    return true;
  }
  if (x < 20 || x > W - 20 || y > G.water - 10 || G.world.hit(x, y, R + 1)) {
    note('Pas de place ici : visez un endroit dégagé');
    return true;
  }
  if (G.level?.sun) {
    for (let up = y; up > 0; up -= 4) {
      if (G.world.solid(x, up)) {
        note('La bouture ne prend qu’à ciel ouvert');
        return true;
      }
    }
  }
  spend();
  sparkle(u.x, u.y);
  Object.assign(u, { x, y, vx: 0, vy: 0, ground: false });
  sparkle(x, y);
  sfx.warp();
  endTurn(false);
  return true;
}

function detonate(s) {
  explode(s.x, s.y, s.rad, s.dmg);
  if (s.id !== 'pasteque') return;
  for (let i = 0; i < 6; i += 1) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.3;
    const v = 4.6 + (i % 2);
    G.shots.push({
      id: 'pepin', x: s.x, y: s.y - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: 4, age: 0, owner: null, rad: 28, dmg: 24, spin: 0,
    });
  }
}

export const blast = (d, rad, dmg) => (
  d < rad * 1.35 ? dmg * Math.min(1, 1.25 - d / (rad * 1.35)) : 0
);

// Bugs burst at the first blow, bags catch fire.
function strike(o) {
  if (o.kind === 'bug') {
    if (o.gone) return;
    o.gone = true;
    sfx.pop();
    leaves(o.x, o.y);
  } else {
    o.lit = o.lit || 14;
  }
}

export function ring(bell) {
  if (bell.rung) return;
  bell.rung = 1;
  sfx.bell();
  const gate = G.world.gates[bell.gate];
  if (!gate || gate.open) return;
  G.world.openGate(gate);
  G.look = { x: gate.x + gate.w / 2, y: gate.y + gate.h / 2 };
  note('Ding ! Une porte s’ouvre');
}

function hurt(u, amount) {
  if (u.team === 0) G.harm += amount;
  const real = Math.min(amount, Math.max(0, u.hp - u.hurt));
  u.hurt += amount;
  if (!G.active || u.team === G.side) return;
  G.stats[G.side].damage += real;
  G.shotTotal += real;
  G.stats[G.side].best = Math.max(G.stats[G.side].best, G.shotTotal);
}

export function explode(x, y, rad, dmg) {
  G.world.carve(x, y, rad);
  sfx.boom(rad);
  G.shake = Math.max(G.shake, rad / 7);
  G.fx.push({ type: 'flash', x, y, rad, life: 18, max: 18 });
  dirt(x, y, Math.round(rad / 2.4));
  for (let i = 0; i < 7; i += 1) {
    const a = Math.random() * 7;
    G.fx.push({
      type: 'smoke', x: x + Math.cos(a) * rad * 0.5,
      y: y + Math.sin(a) * rad * 0.5, vx: Math.cos(a) * 0.5,
      vy: Math.sin(a) * 0.4 - 0.5, size: rad * 0.34, life: 46, max: 46,
    });
  }
  for (const b of [...alive(), ...G.objects, ...G.crates]) {
    const dx = b.x - x;
    const dy = b.y - y - 5;
    const d = Math.max(0, Math.hypot(dx, dy) - b.r);
    const force = blast(d, rad, 1);
    if (force <= 0) continue;
    const len = Math.hypot(dx, dy) || 1;
    const kick = force * (3.2 + rad / 13);
    b.ground = false;
    b.vx += (dx / len) * kick;
    b.vy += (dy / len) * kick - force * 1.8;
    if (b.kind === 'unit') hurt(b, force * dmg);
    else if (b.kind !== 'crate') strike(b);
  }
  for (const b of G.bells) {
    if (Math.hypot(b.x - x, b.y - y) < rad * 1.2 + 12) ring(b);
  }
}

/* ---------- Physics ---------- */

function stepBody(b) {
  const w = G.world;
  if (b.ground) {
    if (w.hit(b.x, b.y + 1.5, b.r)) {
      b.vx = 0;
      b.vy = 0;
      b.glide = false;
      return;
    }
    b.ground = false;
  }
  b.vy += GRAV;
  if (b.chute) b.vy = Math.min(b.vy, 2.2);
  if (b.glide) b.vy = Math.min(b.vy, 3);
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) / 2));
  for (let i = 0; i < n; i += 1) {
    const nx = b.x + b.vx / n;
    const ny = b.y + b.vy / n;
    if (!w.hit(nx, ny, b.r)) {
      b.x = nx;
      b.y = ny;
      continue;
    }
    const [ax, ay] = w.normal(nx, ny, b.r + 2);
    const into = b.vx * ax + b.vy * ay;
    const impact = -into;
    if (into < 0) {
      // A hopping unit slides along walls instead of losing its jump.
      const grip = b.hop && ay > -0.5 ? 1 : 0.78;
      const give = b.hop && ay > -0.5 ? 1.02 : 1.25;
      b.vx = (b.vx - give * into * ax) * grip;
      b.vy = (b.vy - give * into * ay) * grip;
    }
    if (w.hit(b.x, b.y, b.r)) {
      b.x += ax * 1.5;
      b.y += ay * 1.5;
    }
    // Keep sliding along the obstacle, otherwise corners would hold bodies.
    if (!w.hit(b.x + b.vx / n, b.y + b.vy / n, b.r)) {
      b.x += b.vx / n;
      b.y += b.vy / n;
    } else if (!w.hit(b.x, b.y + b.vy / n, b.r)) {
      b.y += b.vy / n;
    } else if (!w.hit(b.x + ax, b.y + ay, b.r)) {
      b.x += ax;
      b.y += ay;
    }
    if (impact > SAFE_FALL && b.kind === 'unit') {
      hurt(b, 4 + (impact - SAFE_FALL) * 5);
      dirt(b.x, b.y + R, 6);
    }
    if (impact > 2) b.squash = Math.min(0.5, impact / 14);
    const slow = Math.hypot(b.vx, b.vy) < 1.3;
    b.stall = slow ? (b.stall || 0) + 1 : 0;
    const rests = w.holds(b.x, b.y + 2.5, b.r) || b.stall > 90;
    if ((slow || (impact < 2 && ay < -0.55)) && rests) {
      b.stall = 0;
      b.ground = true;
      b.chute = false;
      b.glide = false;
      b.hop = false;
      b.vx = 0;
      b.vy = 0;
    }
    return;
  }
}

const touchesBell = (x, y, r) => G.bells.some(
  (b) => !b.rung && Math.hypot(b.x - x, b.y - y) < r + 11,
);

// Shared by real shots and by the computer player's simulations.
export function stepShot(s, ghost) {
  const w = G.world;
  s.age += 1;
  s.vy += GRAV;
  if (s.windy) s.vx += G.wind * s.windy;
  s.spin += s.vx * 0.04;
  const n = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy) / 3));
  for (let i = 0; i < n; i += 1) {
    const nx = s.x + s.vx / n;
    const ny = s.y + s.vy / n;
    if (s.y > G.water + 4) return 'water';
    if (!s.bounce) {
      s.x = nx;
      s.y = ny;
      if (w.solid(nx, ny) || touchesBell(nx, ny, s.r)) return 'boom';
      if (s.age > 1) {
        for (const u of G.units) {
          if (u.hp <= 0 || (u === s.owner && s.age < 14)) continue;
          if (Math.hypot(u.x - nx, u.y - ny) < u.r + s.r) return 'boom';
        }
        for (const b of G.objects) {
          if (Math.hypot(b.x - nx, b.y - ny) < b.r + s.r) return 'boom';
        }
      }
    } else if (touchesBell(nx, ny, s.r)) {
      return 'boom';
    } else if (w.hit(nx, ny, s.r)) {
      const [ax, ay] = w.normal(nx, ny, s.r + 2);
      const into = s.vx * ax + s.vy * ay;
      if (into < 0) {
        s.vx = (s.vx - (1 + s.bounce) * into * ax) * 0.84;
        s.vy = (s.vy - (1 + s.bounce) * into * ay) * 0.84;
      }
      if (into < -1.5 && !ghost) sfx.bounce();
      if (w.hit(s.x, s.y, s.r)) {
        s.x += ax;
        s.y += ay;
      }
      break;
    } else {
      s.x = nx;
      s.y = ny;
    }
  }
  if (s.fuse !== undefined) {
    s.fuse -= 1;
    if (s.fuse <= 0) return 'boom';
    if (!ghost && s.fuse % 60 === 0) sfx.tick();
  }
  if (s.x < -900 || s.x > W + 900) return 'lost';
  if (!ghost && s.windy && s.age % 2 === 0) {
    G.fx.push({
      type: 'smoke', x: s.x, y: s.y, vx: 0, vy: -0.1, size: 5, life: 26, max: 26,
    });
  }
  return null;
}

function stepCrates() {
  for (const c of G.crates) {
    stepBody(c);
    if (c.y > G.water + 6) {
      c.gone = true;
      splash(c.x);
      continue;
    }
    const u = alive().find((a) => Math.hypot(a.x - c.x, a.y - c.y) < 25);
    if (!u || u.dying) continue;
    c.gone = true;
    sfx.bonus();
    sparkle(c.x, c.y);
    if (c.gift === 'soin') {
      u.hp += 25;
      addText(u.x, u.y - 46, '+25', '#2f8f3e');
      note(`${u.name} trouve du terreau : +25 points de vie`);
    } else {
      G.ammo[u.team][c.gift] += 1;
      note(`${u.name} trouve : ${weaponById(c.gift).name}`);
    }
  }
  G.crates = G.crates.filter((c) => !c.gone);
}

function drown(u) {
  if (u.team === 0) G.harm += 1;
  u.hp = 0;
  u.hurt = 0;
  u.dying = false;
  splash(u.x);
  note(`${u.name} coule à pic`);
}

/* ---------- Effects ---------- */

function addText(x, y, text, color) {
  G.texts.push({ x, y, text, color, life: 80 });
}

export function dirt(x, y, n) {
  const { soil, grass } = G.world.theme;
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * 7;
    const v = 1 + Math.random() * 5;
    G.fx.push({
      type: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2,
      size: 2 + Math.random() * 4, color: `rgb(${i % 4 ? soil : grass})`,
      life: 50, max: 50,
    });
  }
}

function leaves(x, y) {
  for (let i = 0; i < 12; i += 1) {
    G.fx.push({
      type: 'bit', x, y, vx: (Math.random() - 0.5) * 7,
      vy: -2 - Math.random() * 5, size: 7, color: '#4fa83a', life: 80, max: 80,
    });
  }
}

export function sparkle(x, y) {
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    G.fx.push({
      type: 'bit', x, y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, size: 4,
      color: '#ffe45c', life: 30, max: 30,
    });
  }
}

export function splash(x) {
  sfx.splash();
  for (let i = 0; i < 18; i += 1) {
    G.fx.push({
      type: 'bit', x: x + (Math.random() - 0.5) * 20, y: G.water - 2,
      vx: (Math.random() - 0.5) * 5, vy: -3 - Math.random() * 5, size: 5,
      color: '#d8f3ff', life: 46, max: 46,
    });
  }
}

function stepFx() {
  G.shake *= 0.88;
  for (const f of G.fx) {
    f.life -= 1;
    if (f.vx === undefined) continue;
    f.x += f.vx;
    f.y += f.vy;
    if (f.type === 'bit') f.vy += 0.2;
  }
  G.fx = G.fx.filter((f) => f.life > 0);
  for (const t of G.texts) {
    t.life -= 1;
    t.y -= 0.45;
  }
  G.texts = G.texts.filter((t) => t.life > 0);
}
