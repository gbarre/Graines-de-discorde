// Page wiring: menu, inputs, camera and the frame loop.
import { cleanSeed, randomSeed } from './rng.js';
import { W } from './world.js';
import { TrackedWorld } from './tracked.js';
import {
  G, TEAMS, WEAPONS, isCpu, isPuzzle, newGame, pickTarget, skipTurn, step, weaponById,
} from './game.js';
import { cpuStep } from './ai.js';
import { draw, drawOverlay, drawVeg, drawWeapon } from './render.js';
import { setMuted, unlock } from './audio.js';
import { LEVELS, starsFor } from './story.js';
import {
  evacBrief, evacHud, evacNext, evacResult, evacTotal, openEvac, paintEvac,
  pickRole, pickRoleAt, tapSprout,
} from './evacui.js';
import { evacStep } from './evac.js';
import { frozenKeys, keyList } from './keys.js';
import { generate } from './evacgen.js';
import {
  introLines, nextLevel, objective, paintMap, rulesList, stockText, summary, talk,
} from './storyui.js';

const $ = (id) => document.getElementById(id);
const view = $('view');
const ctx = view.getContext('2d');
const cam = { x: W / 2, y: 500, z: 1, zoom: 1, free: false };
const coarse = matchMedia('(pointer:coarse)').matches;
// True as soon as a mouse is there, even on a laptop with a touch screen.
const desk = matchMedia('(any-hover:hover) and (any-pointer:fine)').matches;
const KEY = 'graines-de-discorde';
let size = { w: 1, h: 1, dpr: 1 };
let paused = false;
let seed = '';

/* ---------- Saved options ---------- */

const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
})();
const options = {
  mode: 'cpu', level: 'facile', size: 4, mute: false, progress: {}, evac: {}, rank: 1, wild: 0,
  relief: false,
  ...saved,
};
let evacMode = false; // Which level list the story screen shows.
let fast = false;
let wild = null; // The generated level being played, if any.
let relief = null; // The 2.5D view, loaded on demand.
let swing = 0;
let lastX = 0;
let chapterLevel = -1; // Index of the running story level, or -1.

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(options));
  } catch {
    // Storage may be unavailable: options then last for this visit only.
  }
}

/* ---------- Level and menu ---------- */

function loadLevel(next) {
  seed = cleanSeed(next) || randomSeed();
  $('seed').value = seed;
  const world = new TrackedWorld(seed);
  newGame(world, { ...options });
  G.phase = 'menu';
  $('kind').textContent = world.kind;
  $('mood').textContent = world.theme.name;
  if (location.hash.slice(1) !== seed) {
    try {
      history.replaceState(null, '', `#${seed}`);
    } catch {
      location.hash = seed;
    }
  }
}

function closeAll() {
  paused = false;
  for (const id of ['pause', 'over', 'arsenal', 'talk', 'story', 'end']) {
    $(id).hidden = true;
  }
}

function showMenu() {
  closeAll();
  evacMode = false;
  chapterLevel = -1;
  loadLevel(seed);
  const { done, stars, total } = summary(options.progress);
  $('story-hint').textContent = done
    ? `${done} niveaux sur ${total}, ${stars} étoiles`
    : 'Puzzles, batailles, armes à découvrir';
  const safe = Object.keys(options.evac).length;
  $('evac-hint').textContent = safe
    ? `${safe} niveaux sur ${evacTotal}`
    : 'Guidez la troupe vers la serre';
  document.body.className = 'in-menu';
}

/* ---------- Story mode ---------- */

function showStory() {
  closeAll();
  G.phase = 'menu';
  document.body.className = 'in-menu';
  $('story-title').textContent = evacMode ? 'Évacuation' : 'La Graine d’or';
  if (evacMode) paintEvac(options.evac, options.rank, options.wild);
  else paintMap(options.progress);
  $('story').hidden = false;
  const now = $('chapters').querySelector('.now');
  now?.scrollIntoView({ block: 'center' });
}

// Controls to recall on some levels: touch first, then keyboard.
const TIPS = {
  racines: [
    'Flèches pour marcher, Saut pour franchir les rebords',
    'Flèches gauche et droite pour marcher, Entrée pour sauter',
  ],
  pois: [
    'Glissez depuis Raymond pour viser, maintenez Feu, relâchez',
    'Flèches haut et bas pour viser, Espace maintenu puis relâché pour tirer',
  ],
  clochette: [
    'Glissez le décor pour regarder autour, pincez pour dézoomer',
    'Glissez le décor pour regarder autour, molette pour dézoomer',
  ],
  pluie: [
    'Choisissez l’arme, puis touchez la carte pour viser',
    'Choisissez l’arme, puis cliquez sur la carte pour viser',
  ],
};

function startLevel(index, chat = true) {
  unlock();
  closeAll();
  chapterLevel = index;
  const level = LEVELS[index];
  const world = new TrackedWorld(level.seed || `histoire-${level.id}`, level);
  newGame(world, { mode: 'cpu', level: level.level || 'facile', size: 4 }, level);
  $('tag').textContent = `${index + 1}. ${level.name}`;
  document.body.className = 'in-game';
  document.activeElement?.blur();
  const first = G.units[0];
  Object.assign(cam, { x: first.x, y: first.y, zoom: 1, free: false });
  syncRelief();
  if (!chat) return;
  paused = true;
  talk(introLines(level), () => {
    paused = false;
    const tip = TIPS[level.id];
    if (tip) toast(tip[coarse ? 0 : 1], 7000);
  });
}

// Builds a fresh level from a seed. The robot needs a moment to check it.
const WILD = -2;
function startWild(text) {
  unlock();
  const name = cleanSeed(text || '') || randomSeed();
  $('wait').hidden = false;
  setTimeout(() => {
    wild = generate(name, options.rank);
    $('wait').hidden = true;
    if (wild) startEvacLevel(WILD);
    else startWild();
  }, 60);
}

function startEvacLevel(index, tell = true) {
  unlock();
  closeAll();
  chapterLevel = index;
  evacMode = true;
  fast = false;
  if (index !== WILD) wild = null;
  openEvac(index, wild);
  document.body.className = 'in-evac';
  document.activeElement?.blur();
  const [x, y] = G.level.hatch;
  const side = G.level.hatch[2] || 1;
  Object.assign(cam, {
    x: x + 60 * side, y: y + 90, zoom: 1, free: true,
  });
  cam.z = evacZoom();
  syncRelief();
  if (!tell) return;
  toast(wild ? `Graine : ${wild.name}` : evacBrief(index), 6500);
}

function hasWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

// Loads Three.js on first use, then builds the current level in volume.
async function syncRelief() {
  if (options.relief && !relief && !hasWebGL()) {
    options.relief = false;
    toast('Vue 2,5D indisponible : WebGL est désactivé dans ce navigateur', 6000);
  }
  const wanted = options.relief && (evacuating() || playing());
  $('ev-view').textContent = options.relief ? 'Vue 2D' : 'Vue 2,5D';
  if (!wanted) {
    $('relief').hidden = true;
    return;
  }
  const { world } = G;
  try {
    if (!relief) {
      toast('Chargement de la 2,5D…');
      const { View3D } = await import('./view3d.js');
      relief = relief || new View3D($('relief'));
    }
    // The player may have moved on while the library was loading.
    const busy = evacuating() || playing();
    if (!options.relief || !busy || G.world !== world) return;
    $('relief').hidden = false;
    relief.load();
  } catch (error) {
    console.warn(error);
    options.relief = false;
    $('relief').hidden = true;
    $('ev-view').textContent = 'Vue 2,5D';
    toast('La 2,5D n’a pas pu se charger : retour à la 2D', 6000);
  }
}

const inRelief = () => (
  (evacuating() || playing()) && !$('relief').hidden && relief?.world === G.world
);

// Runs a level of whichever list is open.
const launchLevel = (index, tell) => (
  evacMode ? startEvacLevel(index, tell) : startLevel(index, tell)
);

function endEvac() {
  const box = $('end');
  if (!box.hidden) return;
  const { won, stars } = evacResult();
  const { id, hint } = G.level;
  if (won && wild) {
    options.wild += 1;
    save();
  } else if (won) {
    const old = options.evac[id] || [];
    options.evac = {
      ...options.evac, [id]: stars.map((s, i) => Boolean(s || old[i])),
    };
    save();
  }
  const last = !wild && chapterLevel === evacTotal - 1;
  $('end-next').textContent = wild ? 'Nouvelle graine' : 'Niveau suivant';
  const rest = G.level.need - G.evac.saved;
  $('end-title').textContent = won ? 'Évacués !' : 'À replanter';
  $('end-rules').innerHTML = rulesList(G.level, won ? stars : null);
  $('end-hint').textContent = won
    ? `${G.evac.saved} pousses à l’abri sur ${G.level.total}.`
    : `Il en manquait ${rest}. Indice : ${hint}`;
  $('end-next').hidden = !won || last;
  $('end-retry').className = won ? '' : 'main';
  box.hidden = false;
  (won && !last ? $('end-next') : $('end-retry')).focus();
}

function endLevel() {
  const box = $('end');
  if (!box.hidden || !$('talk').hidden) return;
  const level = LEVELS[chapterLevel];
  const won = G.winner === 0;
  const show = () => {
    const stars = won ? starsFor(level, G) : null;
    if (won) {
      const old = options.progress[level.id] || [];
      options.progress = {
        ...options.progress,
        [level.id]: stars.map((s, i) => Boolean(s || old[i])),
      };
      save();
    }
    const last = chapterLevel === LEVELS.length - 1;
    $('end-next').textContent = 'Niveau suivant';
    $('end-title').textContent = won ? 'Récolté !' : G.lost || 'À replanter';
    $('end-rules').innerHTML = rulesList(level, stars);
    $('end-hint').textContent = won
      ? (last ? 'Fin de l’histoire. Le printemps vous remercie.' : '')
      : `Indice : ${level.hint}`;
    $('end-next').hidden = !won || last;
    $('end-retry').className = won ? '' : 'main';
    box.hidden = false;
    (won && !last ? $('end-next') : $('end-retry')).focus();
  };
  if (won && level.outro) talk(level.outro, show);
  else show();
}

function start() {
  unlock();
  if (cleanSeed($('seed').value) !== seed || G.phase !== 'menu') {
    loadLevel($('seed').value);
  }
  newGame(G.world, { ...options });
  closeAll();
  chapterLevel = -1;
  document.body.className = 'in-game';
  document.activeElement?.blur();
  cam.zoom = 1;
  cam.free = false;
  syncRelief();
  setTimeout(() => {
    if (playing() && !G.level && G.turn <= 2 && !isCpu()) {
      toast(coarse
        ? 'Glissez depuis votre légume pour viser, puis maintenez Feu'
        : 'Flèches pour viser et marcher, Entrée pour sauter, Espace pour tirer');
    }
  }, 3200);
}

function syncOptions() {
  for (const name of ['mode', 'level', 'size']) {
    for (const input of document.getElementsByName(name)) {
      input.checked = input.value === String(options[name]);
    }
  }
  $('level-row').hidden = options.mode !== 'cpu';
  $('mute').setAttribute('aria-pressed', String(options.mute));
  setMuted(options.mute);
}

let toastTimer = 0;
function toast(text, time = 2800) {
  const box = $('toast');
  box.textContent = text;
  box.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('on'), time);
}
G.say = toast;

async function copySeed(button) {
  const before = button.textContent;
  try {
    await navigator.clipboard.writeText(seed);
    button.textContent = 'Copiée';
  } catch {
    button.textContent = seed;
  }
  setTimeout(() => {
    button.textContent = before;
  }, 1600);
}

/* ---------- Arsenal ---------- */

function icon(canvas, id, scale = 1.35) {
  const dpr = 2;
  const box = 48;
  canvas.width = box * dpr;
  canvas.height = box * dpr;
  const c = canvas.getContext('2d');
  c.scale(dpr, dpr);
  c.translate(box / 2, box / 2);
  c.scale(scale, scale);
  drawWeapon(c, id);
}

$('weapons').innerHTML = WEAPONS.map((w, i) => `
  <button type="button" id="w-${w.id}" data-id="${w.id}">
    <canvas aria-hidden="true"></canvas>
    <span><b>${w.name}</b><small>${w.desc}</small></span>
    <i></i><kbd>${(i + 1) % 10}</kbd>
  </button>`).join('');
for (const w of WEAPONS) icon($(`w-${w.id}`).querySelector('canvas'), w.id);

const human = () => G.active && !isCpu() && !paused;

function choose(id) {
  if (!human() || G.phase !== 'play' || G.charging || G.fly || G.fired) return;
  if (G.ammo[G.side][id] <= 0) {
    toast('Plus de munitions');
    return;
  }
  G.weapon = id;
  $('arsenal').hidden = true;
  const w = weaponById(id);
  if (w.mode === 'map') {
    cam.zoom = Math.min(cam.zoom, 0.8);
    toast(w.desc);
  }
}

$('weapons').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (button) choose(button.dataset.id);
});

function toggleArsenal() {
  if (!human() || G.phase !== 'play' || G.fired) return;
  const box = $('arsenal');
  box.hidden = !box.hidden;
  if (box.hidden) return;
  $('skip').hidden = isPuzzle();
  for (const w of WEAPONS) {
    const left = G.ammo[G.side][w.id];
    const button = $(`w-${w.id}`);
    button.disabled = left <= 0;
    button.hidden = Boolean(G.level) && !G.level.ammo?.[w.id] && left <= 0;
    button.querySelector('i').textContent = left === Infinity ? '∞' : left;
    button.setAttribute('aria-pressed', String(w.id === G.weapon));
  }
}

/* ---------- Keyboard ---------- */

const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Space: 'fire',
  Enter: 'jump',
};

function press(name, down) {
  if (!human()) return;
  if (name === 'jump') {
    G.input.lift = down;
    if (down) G.input.jump = true;
  } else {
    G.input[name] = down;
  }
  if (down) cam.free = false;
}

const blocked = () => ['over', 'end', 'talk'].some((id) => !$(id).hidden);
const evacuating = () => document.body.className === 'in-evac';
const playing = () => document.body.className === 'in-game';

// Arrow keys being held, to move the view.
const held = new Set();

// Keyboard shortcuts of the evacuation mode.
function evacKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || !$('end').hidden) return;
  if (e.code === 'Escape') {
    held.clear();
    setPause($('pause').hidden);
  } else if (!$('pause').hidden) {
    return;
  } else if (/^Digit[1-6]$/.test(e.code)) {
    pickRoleAt(Number(e.code[5]) - 1);
  } else if (e.code.startsWith('Arrow')) {
    e.preventDefault();
    held.add(e.code);
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) paused = !paused;
  } else if (e.code === 'KeyV') {
    $('ev-view').click();
  } else if (e.code === 'KeyF') {
    fast = !fast;
  } else if (e.code === 'KeyR') {
    startEvacLevel(chapterLevel, false);
  }
}

addEventListener('keydown', (e) => {
  if (evacuating()) {
    evacKey(e);
    return;
  }
  if (!playing() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape') {
    if (!$('arsenal').hidden) $('arsenal').hidden = true;
    else if (!blocked()) setPause(!paused);
    return;
  }
  if (paused || blocked()) return;
  if (KEYS[e.code]) {
    e.preventDefault();
    if (!e.repeat) press(KEYS[e.code], true);
  } else if (/^Digit\d$/.test(e.code)) {
    choose(WEAPONS[(Number(e.code[5]) + 9) % 10].id);
  } else if (e.code === 'Tab') {
    e.preventDefault();
    toggleArsenal();
  } else if (e.code === 'KeyV') {
    $('ev-view').click();
  } else if (e.code === 'KeyF') {
    cycleFuse();
  } else if (e.code === 'KeyR' && G.level) {
    startLevel(chapterLevel, false);
  }
});
addEventListener('keyup', (e) => {
  held.delete(e.code);
  if (KEYS[e.code] && playing()) press(KEYS[e.code], false);
});
addEventListener('blur', () => {
  held.clear();
  G.input = {};
});

// Give the keyboard back to the game after a click on a button.
for (const id of ['hud', 'pad', 'ev-top', 'ev-low', 'ev-view']) {
  $(id).addEventListener('click', (e) => {
    if (e.detail) document.activeElement?.blur();
  });
}
document.documentElement.classList.toggle('desk', desk);
$('frozen-keys').innerHTML = frozenKeys;

/* ---------- On-screen buttons ---------- */

for (const button of document.querySelectorAll('[data-key]')) {
  const name = button.dataset.key;
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    unlock();
    button.setPointerCapture(e.pointerId);
    press(name, true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, () => press(name, false));
  }
  button.addEventListener('contextmenu', (e) => e.preventDefault());
}

function cycleFuse() {
  if (human()) G.fuse = (G.fuse % 5) + 1;
}

/* ---------- Pointer on the map: aim, pan, pinch, pick ---------- */

const touches = new Map();
let gesture = null;

const toWorld = (x, y) => (inRelief() ? relief.pick(x, y) : {
  x: (x - size.w / 2) / cam.z + cam.x,
  y: (y - size.h / 2) / cam.z + cam.y,
});
const toScreen = (x, y) => (inRelief() ? relief.project(x, y) : {
  x: (x - cam.x) * cam.z + size.w / 2,
  y: (y - cam.y) * cam.z + size.h / 2,
});

function aimAt(x, y) {
  const u = G.active;
  const p = toWorld(x, y);
  const dx = p.x - u.x;
  const dy = p.y - u.y + 3;
  if (Math.hypot(dx, dy) < 14) return;
  u.face = dx < 0 ? -1 : 1;
  u.aim = Math.max(-1.45, Math.min(1.5, Math.atan2(-dy, Math.abs(dx))));
}

const spread = () => {
  const [a, b] = [...touches.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};

view.addEventListener('pointerdown', (e) => {
  if (!evacuating() && (!playing() || paused)) return;
  unlock();
  $('arsenal').hidden = true;
  view.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) {
    gesture = { type: 'pinch', from: spread(), zoom: cam.zoom };
    return;
  }
  const u = G.active;
  let near = false;
  if (u && human() && G.phase === 'play' && !evacuating()) {
    const at = toScreen(u.x, u.y);
    near = Math.hypot(e.clientX - at.x, e.clientY - at.y) < 125
      && weaponById(G.weapon).mode !== 'map';
  }
  gesture = {
    type: near ? 'aim' : 'pan', x: e.clientX, y: e.clientY, cx: cam.x,
    cy: cam.y, moved: false,
  };
});

view.addEventListener('pointermove', (e) => {
  if (!touches.has(e.pointerId) || !gesture) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture.type === 'pinch') {
    if (touches.size === 2) setZoom(gesture.zoom * (spread() / gesture.from));
    return;
  }
  const dx = e.clientX - gesture.x;
  const dy = e.clientY - gesture.y;
  // Fingers wobble: a tap on a sprout must not turn into a pan.
  const slack = evacuating() && e.pointerType !== 'mouse' ? 18 : 7;
  if (Math.hypot(dx, dy) > slack) gesture.moved = true;
  if (!gesture.moved) return;
  if (gesture.type === 'aim') {
    if (human() && G.phase === 'play') aimAt(e.clientX, e.clientY);
  } else {
    cam.free = true;
    cam.x = gesture.cx - dx / cam.z;
    cam.y = gesture.cy - dy / cam.z;
  }
});

function release(e) {
  touches.delete(e.pointerId);
  const g = gesture;
  if (touches.size === 0) {
    gesture = null;
  }
  if (e.type !== 'pointerup' || !g || g.moved || g.type === 'pinch') return;
  if (evacuating()) {
    const p = toWorld(e.clientX, e.clientY);
    tapSprout(p.x, p.y, 40 / cam.z);
    return;
  }
  if (!human() || G.phase !== 'play') return;
  const p = toWorld(e.clientX, e.clientY);
  if (!pickTarget(p.x, p.y) && g.type === 'aim') aimAt(e.clientX, e.clientY);
  else if (G.phase !== 'play') cam.free = false;
}
view.addEventListener('pointerup', release);
view.addEventListener('pointercancel', release);

function setZoom(value) {
  cam.zoom = Math.max(0.45, Math.min(2, value));
}
view.addEventListener('wheel', (e) => {
  e.preventDefault();
  setZoom(cam.zoom * (e.deltaY > 0 ? 0.9 : 1.1));
}, { passive: false });

/* ---------- Dialogs ---------- */

function setPause(value) {
  paused = value;
  G.input = {};
  $('pause').hidden = !value;
  $('hint').hidden = !G.level;
  $('pause-rules').hidden = !G.level;
  if (G.level) $('pause-rules').innerHTML = rulesList(G.level);
  $('keys').innerHTML = keyList(evacuating(), Boolean(G.level));
  $('pause-menu').textContent = G.level ? 'Carte des niveaux' : 'Retour au sachet';
  if (value) $('resume').focus();
}

function showOver() {
  const box = $('over');
  if (!box.hidden) return;
  const w = G.winner;
  $('result').textContent = w < 0
    ? 'Match nul, tout le monde à la soupe'
    : `Victoire des ${TEAMS[w].name}`;
  $('stats').innerHTML = TEAMS.map((t, i) => `
    <div><b style="color:${t.color}">${t.name}</b>
    <span>${Math.round(G.stats[i].damage)} dégâts infligés</span>
    <span>Meilleur tour : ${Math.round(G.stats[i].best)}</span></div>`).join('');
  const face = $('champion');
  face.width = 240;
  face.height = 240;
  const c = face.getContext('2d');
  c.translate(120, 158);
  c.scale(5, 5);
  drawVeg(c, Math.max(0, w), { aim: 0.4, t: 50 });
  $('over-seed').textContent = seed;
  box.hidden = false;
}

const click = (id, fn) => $(id).addEventListener('click', fn);
click('play', start);
click('dice', () => loadLevel(randomSeed()));
click('copy', (e) => copySeed(e.currentTarget));
click('over-copy', (e) => copySeed(e.currentTarget));
click('again', start);
click('other', () => {
  loadLevel(randomSeed());
  start();
});
click('over-menu', showMenu);
const restart = () => {
  if (G.level) launchLevel(chapterLevel, false);
  else start();
};
click('pause-menu', () => (G.level ? showStory() : showMenu()));
click('restart', restart);
click('retry', restart);
click('hint', () => {
  setPause(false);
  toast(G.level.hint, 7000);
});
click('open-story', () => {
  unlock();
  evacMode = false;
  showStory();
});
click('open-evac', () => {
  unlock();
  evacMode = true;
  showStory();
});
click('story-back', showMenu);
click('story-play', () => launchLevel(
  evacMode ? evacNext(options.evac) : nextLevel(options.progress),
));
click('end-next', () => (
  evacMode && wild ? startWild() : launchLevel(chapterLevel + 1)
));
$('chapters').addEventListener('submit', (e) => {
  e.preventDefault();
  startWild($('wild-seed').value);
});
$('chapters').addEventListener('change', (e) => {
  if (e.target.name !== 'rank') return;
  options.rank = Number(e.target.value);
  save();
});
click('end-retry', () => launchLevel(chapterLevel, false));
click('ev-pause', () => {
  paused = !paused;
});
click('ev-fast', () => {
  fast = !fast;
});
click('ev-retry', restart);
click('ev-view', () => {
  options.relief = !options.relief;
  save();
  syncRelief();
});
click('ev-menu', () => setPause(true));
click('ev-stop', () => {
  G.evac.done = true;
});
$('jobs').addEventListener('click', (e) => {
  pickRole(e.target.closest('button')?.dataset.role);
});
click('end-map', showStory);
$('chapters').addEventListener('click', (e) => {
  const button = e.target.closest('button[data-level]');
  if (button) launchLevel(Number(button.dataset.level));
});
click('resume', () => setPause(false));
click('stop', () => setPause(true));
click('weapon', toggleArsenal);
click('close', () => {
  $('arsenal').hidden = true;
});
click('fuse', cycleFuse);
click('skip', () => {
  $('arsenal').hidden = true;
  if (human()) skipTurn();
});
click('mute', () => {
  options.mute = !options.mute;
  syncOptions();
  save();
});
$('seed').addEventListener('change', (e) => loadLevel(e.target.value));
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  start();
});
$('form').addEventListener('change', (e) => {
  if (e.target.type !== 'radio') return;
  const { name, value } = e.target;
  options[name] = name === 'size' ? Number(value) : value;
  syncOptions();
  save();
  newGame(G.world, { ...options });
  G.phase = 'menu';
});
addEventListener('hashchange', () => {
  const next = cleanSeed(location.hash.slice(1));
  if (!next || next === seed) return;
  seed = next;
  showMenu();
});

/* ---------- Camera and HUD ---------- */

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  size = { w: view.clientWidth, h: view.clientHeight, dpr };
  view.width = Math.round(size.w * dpr);
  view.height = Math.round(size.h * dpr);
  if (inRelief()) relief.resize();
}

// Show the whole level when it stays readable, otherwise let players pan.
function evacZoom() {
  const [x0, y0, x1, y1] = G.level.view;
  const fit = Math.min(size.w / (x1 - x0), (size.h - 230) / (y1 - y0));
  return Math.max(0.5, Math.min(1.8, Math.max(0.85, fit) * cam.zoom));
}

function moveEvacCamera() {
  const [x0, y0, x1, y1] = G.level.view;
  cam.z += (evacZoom() - cam.z) * 0.2;
  const pace = 9 / cam.z;
  cam.x += (held.has('ArrowRight') - held.has('ArrowLeft')) * pace;
  cam.y += (held.has('ArrowDown') - held.has('ArrowUp')) * pace;
  const keep = (v, lo, hi) => (
    lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v))
  );
  const halfW = size.w / 2 / cam.z;
  const top = (size.h / 2 - 100) / cam.z;
  const low = (size.h / 2 - 130) / cam.z;
  cam.x = keep(cam.x, x0 + halfW, x1 - halfW);
  cam.y = keep(cam.y, y0 + top, y1 - low);
}

function moveCamera() {
  if (!playing()) {
    // Frame the level in the area left free by the seed packet.
    const packet = $('form').getBoundingClientRect();
    const wide = size.w > 820;
    const w = wide ? size.w - packet.right : size.w;
    const h = wide ? size.h : Math.max(150, packet.top);
    const z = Math.max(w / (W - 100), h / 900);
    const cx = wide ? packet.right + w / 2 : w / 2;
    cam.z = z;
    const drift = Math.sin(performance.now() / 9000);
    cam.x = W / 2 + (size.w / 2 - cx) / z
      + drift * Math.max(0, (W - 260 - w / z) / 2);
    cam.y = 520 + (size.h / 2 - h / 2) / z;
    return;
  }
  const fit = Math.min(size.w / 560, size.h / 540);
  const z = Math.max(0.5, Math.min(1.7, fit)) * cam.zoom;
  cam.z += (z - cam.z) * 0.14;
  const t = G.shots[0] || G.look || G.active;
  const lift = (coarse || size.w < 820 ? 55 : 0) / cam.z;
  if (t && !cam.free) {
    const k = G.shots.length ? 0.16 : 0.08;
    cam.x += (t.x - cam.x) * k;
    cam.y += (Math.max(t.y, -150) + lift - 20 - cam.y) * k;
  }
  cam.x = Math.max(-100, Math.min(W + 100, cam.x));
  const floor = G.water + 150 + lift - size.h / 2 / cam.z;
  cam.y = Math.max(-200, Math.min(floor, cam.y));
}

let shownWeapon = '';
function hud() {
  const mine = human() && G.phase === 'play';
  document.body.dataset.turn = mine ? 'me' : 'wait';
  let kind = G.level ? 'battle' : 'free';
  if (isPuzzle()) kind = 'puzzle';
  document.body.dataset.kind = kind;
  document.body.dataset.wind = G.level?.puzzle && !G.level.wind ? 'no' : 'yes';
  if (G.level) {
    $('aim-text').textContent = objective(G.level, G);
    $('stock').textContent = stockText(G);
  }
  for (let i = 0; i < 2 && kind !== 'puzzle'; i += 1) {
    const list = G.units.filter((u) => u.team === i);
    const full = list.reduce((n, u) => n + (G.level && i ? u.top : 100), 0);
    const hp = list.reduce((n, u) => n + Math.max(0, u.shown * (u.hp > 0)), 0);
    $(`hp${i}`).style.width = `${Math.min(100, (hp / full) * 100)}%`;
    $(`sum${i}`).textContent = Math.ceil(hp);
  }
  const sec = Math.ceil((G.timer || 0) / 60);
  const ticking = G.phase === 'play' || G.phase === 'retreat';
  $('time').textContent = ticking ? sec : '–';
  $('time').classList.toggle('late', ticking && sec <= 5);
  const force = Math.round(Math.abs(G.wind) * 10);
  $('wind-bar').style.cssText = `width:${Math.abs(G.wind) * 50}%;`
    + `${G.wind < 0 ? 'right' : 'left'}:50%`;
  $('wind').setAttribute('aria-label', `Vent ${force} sur 10 vers la ${
    G.wind < 0 ? 'gauche' : 'droite'}`);
  const w = weaponById(G.weapon);
  if (shownWeapon !== w.id) {
    shownWeapon = w.id;
    icon($('weapon-icon'), w.id);
    $('weapon-name').textContent = w.name;
  }
  $('fuse').hidden = !w.fuse;
  $('fuse').textContent = `Mèche ${G.fuse} s`;
  $('weapon').hidden = G.ammo[G.side]?.[G.weapon] <= 0 && !stockText(G);
  document.querySelector('.fire').hidden = $('weapon').hidden;
  if (G.phase === 'over') (G.level ? endLevel : showOver)();
}

/* ---------- Loop ---------- */

function clearView() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, view.width, view.height);
}

let before = performance.now();
let bank = 0;
function frame(now) {
  const gap = Math.min(100, now - before);
  bank = Math.min(80, bank + now - before);
  before = now;
  while (bank >= 1000 / 60) {
    bank -= 1000 / 60;
    if (evacuating()) {
      for (let i = fast ? 3 : 1; i > 0 && !paused && !G.evac.done; i -= 1) {
        evacStep();
      }
      moveEvacCamera();
    } else if (playing() && !paused) {
      if (G.active && isCpu()) cpuStep();
      step();
      if (G.phase === 'intro' && !isCpu() && G.wait > 68) G.input = {};
      if (G.phase === 'intro') cam.free = false;
      moveCamera();
    } else {
      G.clock += paused ? 0 : 1;
    }
  }
  if (evacuating()) {
    evacHud(paused && $('pause').hidden, fast);
    if (G.evac.done) endEvac();
  } else if (playing()) hud();
  else moveCamera();
  if (inRelief()) {
    // Turn with the real motion of the view: none once it reaches an edge.
    const drift = gesture?.type === 'pan' ? (cam.x - lastX) * cam.z : 0;
    swing = Math.max(-0.2, Math.min(0.2, swing * 0.9 + drift * 0.0016));
    lastX = cam.x;
    relief.look.yaw += (swing - relief.look.yaw) * 0.12;
    relief.render(cam, now / 1000, gap);
    $('relief').dataset.frames = relief.frames;
    if (evacuating()) clearView();
    else drawOverlay(ctx, cam, size.w, size.h, size.dpr, relief.project);
  } else {
    draw(ctx, cam, size.w, size.h, size.dpr);
  }
  requestAnimationFrame(frame);
}

new ResizeObserver(resize).observe(view);
resize();
syncOptions();
seed = cleanSeed(location.hash.slice(1)) || randomSeed();
showMenu();
requestAnimationFrame(frame);

// Handy in the browser console: inspect the running game.
window.partie = G;
