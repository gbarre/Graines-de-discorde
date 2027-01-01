// Computer player: simulates shots, then plays through the same inputs.
import {
  G, alive, blast, makeShot, pickTarget, stepShot, weaponById,
} from './game.js';

const LEVELS = {
  facile: { angle: 0.13, power: 0.09, walks: 1 },
  moyen: { angle: 0.045, power: 0.032, walks: 2 },
  difficile: { angle: 0.008, power: 0.006, walks: 3 },
};

let brain = null;
let owner = null;

export function cpuStep() {
  if (G.phase === 'intro') {
    brain = null;
    owner = null;
    G.input = {};
    return;
  }
  if (G.phase === 'retreat') {
    flee();
    return;
  }
  if (G.phase !== 'play') {
    G.input = {};
    return;
  }
  if (owner !== G.active) {
    owner = G.active;
    brain = play(G.active);
  }
  brain.next();
}

const foes = () => alive(1 - G.side);

function score(x, y, rad, dmg) {
  let total = 0;
  for (const u of alive()) {
    const d = Math.max(0, Math.hypot(u.x - x, u.y - y - 5) - u.r);
    const loss = blast(d, rad, dmg);
    if (!loss) continue;
    const value = Math.min(loss, u.hp) + (loss >= u.hp ? 35 : 0)
      + (u.y > G.water - 130 ? loss * 0.3 : 0);
    total += u.team === G.side ? -value * 1.5 : value;
  }
  return total;
}

function tryShot(u, id, face, aim, power) {
  const shot = makeShot(id, { ...u, face, aim }, power, 3);
  shot.owner = u;
  for (let i = 0; i < 420; i += 1) {
    const end = stepShot(shot, true);
    if (end === 'boom') {
      let value = score(shot.x, shot.y, shot.rad, shot.dmg);
      // When nothing is hit, prefer landing close to an enemy.
      if (value <= 0) {
        const near = Math.min(
          ...foes().map((f) => Math.hypot(f.x - shot.x, f.y - shot.y)),
        );
        value = Math.min(value, 0) - near / 400;
      }
      return { id, face, aim, power, value };
    }
    if (end) break;
  }
  return { id, face, aim, power, value: -50 };
}

function* search(u) {
  let best = { value: -99 };
  const consider = (c) => {
    if (c.value > best.value) best = c;
  };
  let n = 0;
  for (const id of ['pois', 'grenade']) {
    for (const face of [-1, 1]) {
      for (let aim = -0.4; aim < 1.5; aim += 0.095) {
        for (let power = 0.2; power <= 1; power += 0.08) {
          consider(tryShot(u, id, face, aim, power));
          n += 1;
          if (n % 9 === 0) yield null;
        }
      }
    }
  }
  const rough = best;
  for (let i = -3; i <= 3 && rough.id; i += 1) {
    for (let j = -3; j <= 3; j += 1) {
      const power = Math.min(1, rough.power + j * 0.013);
      consider(tryShot(u, rough.id, rough.face, rough.aim + i * 0.016, power));
    }
    yield null;
  }
  for (const f of foes()) {
    const dx = f.x - u.x;
    const dy = f.y - u.y;
    const d = Math.hypot(dx, dy);
    const face = dx < 0 ? -1 : 1;
    const aim = Math.atan2(-dy, Math.abs(dx));
    if (aim < -1.4 || aim > 1.45) continue;
    if (d < 36 && G.ammo[G.side].poireau > 0) {
      consider({ id: 'poireau', face, aim: Math.max(0.3, aim), value: 62 });
    }
    if (d < 420 && clear(u, f, d)) {
      consider({ id: 'mais', face, aim, value: f.hp <= 50 ? 74 : 46 });
    }
  }
  if (G.ammo[G.side].noix > 0) {
    for (const f of foes()) {
      let roof = 0;
      while (roof < f.y - f.r && !G.world.solid(f.x, roof)) roof += 2;
      const pack = foes().filter((o) => Math.abs(o.x - f.x) < 90).length;
      if (roof >= f.y - f.r - 2 && pack > 1) {
        consider({ id: 'noix', x: f.x, y: f.y, value: 50 + pack * 12 });
      }
    }
  }
  return best;
}

function clear(u, f, d) {
  for (let t = 16; t < d - f.r; t += 4) {
    const x = u.x + ((f.x - u.x) * t) / d;
    const y = u.y - 3 + ((f.y - u.y + 3) * t) / d;
    if (G.world.solid(x, y)) return false;
    const friend = alive(G.side).some(
      (a) => a !== u && Math.hypot(a.x - x, a.y - y) < a.r + 4,
    );
    if (friend) return false;
  }
  return true;
}

// True when walking that way would not lead to a long drop or the pond.
function safe(u, dir) {
  const x = u.x + dir * 24;
  for (let y = u.y - 30; y < u.y + 90; y += 3) {
    if (G.world.solid(x, y) && y < G.water - 20) return true;
  }
  return false;
}

function* wander(u) {
  const near = foes().sort(
    (a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y),
  )[0];
  let dir = Math.sign(near.x - u.x) || 1;
  if (!safe(u, dir)) dir = -dir;
  let mark = u.x;
  for (let i = 0; i < 150; i += 1) {
    if (u.ground && !safe(u, dir)) break;
    G.input = { left: dir < 0, right: dir > 0 };
    if (i % 24 === 23) {
      if (Math.abs(u.x - mark) < 6) G.input.jump = true;
      mark = u.x;
    }
    yield;
  }
  G.input = {};
  for (let i = 0; i < 90 && !u.ground; i += 1) yield;
}

function* play(u) {
  const level = LEVELS[G.options.level] || LEVELS.moyen;
  let plan = null;
  for (let i = 0; i <= level.walks; i += 1) {
    G.input = {};
    plan = yield* search(u);
    if (plan.value > 20 || i === level.walks || G.timer < 900) break;
    yield* wander(u);
  }
  G.weapon = plan.id || 'pois';
  const weapon = weaponById(G.weapon);
  if (weapon.mode === 'map') {
    for (let i = 0; i < 40; i += 1) yield;
    pickTarget(plan.x + (Math.random() - 0.5) * 900 * level.angle, plan.y);
    return;
  }
  const blur = () => (Math.random() + Math.random() - 1);
  const aim = Math.max(
    -1.4, Math.min(1.5, (plan.aim ?? 0.8) + blur() * level.angle),
  );
  const power = Math.max(
    0.1, Math.min(1, (plan.power ?? 0.5) + blur() * level.power),
  );
  u.face = plan.face || 1;
  G.fuse = 3;
  while (Math.abs(u.aim - aim) > 0.03) {
    u.aim += Math.sign(aim - u.aim) * 0.03;
    yield;
  }
  u.aim = aim;
  for (let i = 0; i < 18; i += 1) yield;
  if (weapon.mode === 'power') {
    G.input = { fire: true };
    while (G.charging || !G.power) {
      if (G.power >= power) G.input.fire = false;
      yield;
    }
    return;
  }
  for (let i = 0; i < 4; i += 1) {
    G.input = { fire: true };
    yield;
    G.input = {};
    for (let j = 0; j < 45; j += 1) yield;
  }
  while (true) yield;
}

function flee() {
  const u = G.active;
  const threat = G.shots.find((s) => s.bounce);
  G.input = {};
  if (!u || !threat || Math.abs(threat.x - u.x) > 140) return;
  const dir = u.x < threat.x ? -1 : 1;
  if (safe(u, dir)) G.input = { left: dir < 0, right: dir > 0 };
}
