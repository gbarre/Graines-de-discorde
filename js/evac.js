// Evacuation mode: sprouts walk on their own, the player hands out jobs.
// Rules and physics only, no DOM access.
import {
  G, dirt, idleStep, newGame, ring, sparkle, splash,
} from './game.js';
import { sfx } from './audio.js';

const SPEED = 0.7;
const SAFE_DROP = 150;
const TALL = 16;
const PLANKS = 14;

export const ROLES = [
  {
    id: 'pioche', name: 'Piocheur',
    desc: 'Creuse droit vers le bas, sauf dans la pierre.',
  },
  {
    id: 'foreur', name: 'Foreur',
    desc: 'Perce le prochain mur de terre qu’il rencontre.',
  },
  {
    id: 'plante', name: 'Planté',
    desc: 'Barre la route aux autres. Touchez-le pour le déraciner.',
  },
  {
    id: 'planeur', name: 'Planeur',
    desc: 'Descend en pissenlit : aucune chute ne lui fait peur.',
  },
  {
    id: 'pont', name: 'Bâtisseur',
    desc: 'Pose un escalier de 14 planches devant lui.',
  },
  {
    id: 'grimpeur', name: 'Grimpeur',
    desc: 'Escalade les murs au lieu de faire demi-tour.',
  },
];
export const roleById = (id) => ROLES.find((r) => r.id === id);

export function startEvac(world, level) {
  newGame(world, { mode: 'duo', size: 0 }, level);
  G.phase = 'evac';
  // Bring the pond close to the foot of the level.
  G.water = Math.min(940, level.view[3] - 20);
  G.evac = {
    level, list: [], out: 0, saved: 0, lost: 0, used: 0, tick: 0,
    stock: { ...level.roles }, role: Object.keys(level.roles)[0], done: false,
  };
}

export const walking = (e) => e.list.length + (e.level.total - e.out);

export function evacStars(e) {
  return [
    e.saved >= e.level.need,
    e.saved === e.level.total,
    e.saved >= e.level.need && e.used <= e.level.par,
  ];
}

function begin(s, id) {
  s.state = id;
  s.next = '';
  s.wait = 0;
  s.planks = 0;
}

// Hands a job to a sprout. Returns an error message, or nothing.
export function assign(s, id) {
  const e = G.evac;
  if (s.state === 'plante') {
    s.state = 'walk';
    s.dir = -s.dir;
    // Planks may have been laid over its feet: step on top of them.
    for (let k = TALL; k > 0; k -= 1) {
      if (solid(s.x, s.y - k)) {
        s.y -= k;
        break;
      }
    }
    sfx.jump();
    return '';
  }
  if (!e.stock[id]) return 'Plus personne pour ce métier';
  const perk = { foreur: 'drill', planeur: 'glide', grimpeur: 'climb' }[id];
  if (perk) {
    if (s[perk]) return 'Il a déjà ce métier';
    s[perk] = true;
  } else {
    // A busy or falling sprout starts this job as soon as it is free.
    if (s.next) return 'Un métier l’attend déjà';
    if (s.state === 'walk' && solid(s.x, s.y)) begin(s, id);
    else s.next = id;
  }
  e.stock[id] -= 1;
  e.used += 1;
  sfx.bounce();
  return '';
}

export function evacStep() {
  const e = G.evac;
  const { level } = e;
  idleStep();
  e.tick += 1;
  if (e.out < level.total && (e.tick - 60) % level.gap === 0) {
    // With two pots, sprouts come out of each in turn.
    const pots = [level.hatch, level.hatch2].filter(Boolean);
    const [x, y, dir = 1] = pots[e.out % pots.length];
    e.list.push({
      x, y, dir, state: 'fall', next: '',
      fallen: 0, step: 0, id: e.out,
    });
    e.out += 1;
    sfx.bounce();
  }
  for (const s of e.list) {
    if (s.next && s.state === 'walk' && solid(s.x, s.y)) begin(s, s.next);
    ACTIONS[s.state](s);
    if (s.y > G.water + 4) {
      s.gone = true;
      splash(s.x);
    }
    for (const b of G.bells) {
      if (Math.hypot(b.x - s.x, b.y - s.y + 9) < 22) ring(b);
    }
    const stung = (level.weeds || []).some(
      ([x, y, w]) => s.x > x && s.x < x + w && Math.abs(s.y - y) < 4,
    );
    if (stung && !s.gone) {
      s.gone = true;
      dirt(s.x, s.y - 8, 8);
      sfx.ouch();
    }
    const [ex, ey] = level.exit;
    if (!s.gone && Math.abs(s.x - ex) < 7 && Math.abs(s.y - ey) < 14) {
      s.gone = true;
      s.safe = true;
      sparkle(s.x, s.y - 10);
      sfx.bonus();
    }
    if (s.gone) e[s.safe ? 'saved' : 'lost'] += 1;
  }
  e.list = e.list.filter((s) => !s.gone);
  if (e.out === level.total && !e.list.length) {
    e.end = (e.end || 0) + 1;
    if (e.end > 50) e.done = true;
  }
}

const solid = (x, y) => G.world.solid(x, y);

function wallAhead(s) {
  const x = s.x + s.dir * 8;
  return solid(x, s.y - 12) || solid(x, s.y - TALL);
}

function facesPlanted(s) {
  return G.evac.list.some((b) => b.state === 'plante' && b !== s
    && Math.abs(b.y - s.y) < 18 && (b.x - s.x) * s.dir > 0
    && Math.abs(b.x - s.x) < 15);
}

function turnOrWork(s) {
  const x = s.x + s.dir * 8;
  // Keep the job when somebody is already drilling right here.
  const busy = G.evac.list.some((o) => o.state === 'bore'
    && Math.abs(o.x - s.x) < 40 && Math.abs(o.y - s.y) < 20);
  if (s.drill && busy) {
    s.dir = -s.dir;
  } else if (s.drill && !G.world.stony(x, s.y - 12)) {
    s.drill = false;
    s.state = 'bore';
    s.wait = 0;
  } else if (s.climb) {
    s.state = 'climb';
  } else {
    s.dir = -s.dir;
  }
}

const ACTIONS = {
  walk(s) {
    s.step += 0.16;
    if (!solid(s.x, s.y)) {
      s.state = 'fall';
      s.fallen = 0;
      return;
    }
    if (facesPlanted(s)) {
      s.dir = -s.dir;
      return;
    }
    if (wallAhead(s)) {
      turnOrWork(s);
      return;
    }
    const nx = s.x + s.dir * SPEED;
    let up = 0;
    while (up <= 7 && solid(nx, s.y - 1 - up)) up += 1;
    if (up > 7) {
      turnOrWork(s);
      return;
    }
    s.x = nx;
    s.y -= up;
    let down = 0;
    while (down < 7 && !solid(s.x, s.y + down)) down += 1;
    if (down < 7) s.y += down;
  },

  fall(s) {
    const speed = s.glide && s.fallen > 12 ? 1 : 3;
    for (let i = 0; i < speed; i += 1) {
      if (solid(s.x, s.y)) {
        if (s.fallen > SAFE_DROP && !s.glide) {
          s.gone = true;
          dirt(s.x, s.y, 9);
          sfx.ouch();
        }
        s.state = 'walk';
        return;
      }
      s.y += 1;
      s.fallen += 1;
    }
  },

  plante(s) {
    if (!solid(s.x, s.y)) s.state = 'walk';
  },

  pioche(s) {
    s.step += 0.2;
    s.wait += 1;
    if (s.wait % 3) return;
    const found = G.world.dig(Math.round(s.x) - 11, s.y, 22, 2);
    if (found.rock) {
      G.say?.('La pierre arrête le piocheur');
      s.state = 'walk';
      return;
    }
    if (!found.soil) {
      s.state = 'walk';
      return;
    }
    s.y += 1;
    if (s.wait % 18 === 0) {
      sfx.dig();
      dirt(s.x, s.y, 2);
    }
  },

  bore(s) {
    s.step += 0.2;
    s.wait += 1;
    if (!solid(s.x, s.y)) {
      // The ground gave way, for instance above a digger: try again later.
      s.drill = true;
      s.state = 'walk';
      return;
    }
    if (s.wait % 3) return;
    const x = Math.round(s.x);
    const left = s.dir > 0 ? x : x - 14;
    const found = G.world.dig(left, s.y - 21, 14, 21);
    if (found.rock) {
      G.say?.('La pierre arrête le foreur');
      s.state = 'walk';
      s.dir = -s.dir;
      return;
    }
    s.idle = found.soil ? 0 : (s.idle || 0) + 1;
    if (s.idle > 3) s.state = 'walk';
    s.x += s.dir;
    if (s.wait % 18 === 0) {
      sfx.dig();
      dirt(s.x + s.dir * 12, s.y - 8, 2);
    }
  },

  pont(s) {
    s.wait += 1;
    if (s.wait % 20) return;
    if (s.planks >= PLANKS) {
      s.state = 'walk';
      return;
    }
    if (solid(s.x + s.dir * 8, s.y - TALL - 3)) {
      s.state = 'walk';
      s.dir = -s.dir;
      return;
    }
    const x = Math.round(s.x);
    G.world.plank(s.dir > 0 ? x - 2 : x - 13, s.y - 3, 15, 3);
    s.planks += 1;
    s.y -= 3;
    s.x += s.dir * 7;
    if (s.planks > PLANKS - 3) sfx.tick();
    else sfx.dig();
  },

  climb(s) {
    s.step += 0.12;
    const x = s.x + s.dir * 8;
    if (solid(s.x, s.y - TALL - 2)) {
      s.dir = -s.dir;
      s.state = 'fall';
      s.fallen = 0;
      return;
    }
    let free = true;
    for (let k = 1; k <= TALL && free; k += 1) free = !solid(x, s.y - k);
    if (free) {
      s.x += s.dir * 9;
      s.state = 'walk';
      return;
    }
    s.y -= 1;
  },
};
