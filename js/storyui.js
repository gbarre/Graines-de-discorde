// Story screens: level map, dialogues and end-of-level card.
import { WEAPONS, weaponById } from './game.js';
import {
  CHAPTERS, GOALS, LEVELS, PEOPLE, starRules,
} from './story.js';
import { drawBug, drawGoldSeed, drawVeg, drawWeapon } from './render.js';

const $ = (id) => document.getElementById(id);
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7L12 17.5 6 20.8l1.3-6.7-5-4.6 6.8-.8z"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7.5a5 5 0 0 1 10 0V10h2v11H5V10zm2.5 0h5V7.5a2.5 2.5 0 0 0-5 0z"/></svg>';

const count = (stars) => (stars || []).filter(Boolean).length;
export const isOpen = (progress, i) => (
  i === 0 || Boolean(progress[LEVELS[i - 1].id])
);
export const nextLevel = (progress) => {
  const i = LEVELS.findIndex((l) => !progress[l.id]);
  return i < 0 ? 0 : i;
};
export const starRow = (stars) => `<span class="stars">${
  [0, 1, 2].map((i) => `<i class="${stars?.[i] ? 'won' : ''}">${STAR}</i>`).join('')
}</span>`;

export function summary(progress) {
  const done = LEVELS.filter((l) => progress[l.id]).length;
  const stars = LEVELS.reduce((n, l) => n + count(progress[l.id]), 0);
  return { done, stars, total: LEVELS.length };
}

export function paintMap(progress) {
  const { stars, total } = summary(progress);
  $('story-sum').textContent = `${stars} étoiles sur ${total * 3}`;
  const current = nextLevel(progress);
  $('chapters').innerHTML = CHAPTERS.map((chapter, c) => {
    const end = CHAPTERS[c + 1]?.from ?? LEVELS.length;
    const cards = LEVELS.slice(chapter.from, end).map((level, k) => {
      const i = chapter.from + k;
      const open = isOpen(progress, i);
      return `<li><button type="button" id="lv-${level.id}" data-level="${i}"
        class="${i === current ? 'now' : ''}" ${open ? '' : 'disabled'}>
        <canvas data-art="${open ? i : ''}" aria-hidden="true"></canvas>
        <span><b>${i + 1}. ${open ? level.name : 'Niveau verrouillé'}</b>
        <small>${level.puzzle ? 'Puzzle' : 'Bataille'}</small></span>
        ${open ? starRow(progress[level.id]) : `<span class="lock">${LOCK}</span>`}
      </button></li>`;
    }).join('');
    return `<section><h3>${chapter.name}</h3><ol>${cards}</ol></section>`;
  }).join('');
  for (const canvas of $('chapters').querySelectorAll('canvas')) {
    const i = canvas.dataset.art;
    const c = prepare(canvas, 48);
    if (i === '') continue;
    const level = LEVELS[i];
    c.scale(1.35, 1.35);
    if (level.gives) drawWeapon(c, level.gives);
    else if (level.goal === 'reach') {
      c.scale(0.8, 0.8);
      drawGoldSeed(c, 0);
    } else if (level.goal === 'bugs') {
      drawBug(c, { x: 0, y: 0 });
    } else {
      c.translate(0, 9);
      drawVeg(c, 1, { aim: 0.1, t: 60, crown: level.id === 'baron' });
    }
  }
}

function prepare(canvas, size) {
  canvas.width = size * 2;
  canvas.height = size * 2;
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  c.translate(size / 2, size / 2);
  return c;
}

/* ---------- Dialogues ---------- */

let queue = [];
let finished = null;

function showLine() {
  const line = queue.shift();
  if (!line) {
    $('talk').hidden = true;
    const done = finished;
    finished = null;
    done?.();
    return;
  }
  const c = prepare($('talk-face'), 96);
  const found = line[0] === 'weapon';
  $('talk').classList.toggle('found', found);
  if (found) {
    const weapon = weaponById(line[1]);
    c.scale(2.7, 2.7);
    drawWeapon(c, weapon.id);
    $('talk-name').textContent = `Découverte : ${weapon.name}`;
    $('talk-text').textContent = weapon.desc;
  } else {
    const who = PEOPLE[line[0]];
    c.translate(0, 18);
    c.scale(2.5, 2.5);
    drawVeg(c, who.team, {
      face: who.team ? -1 : 1, aim: 0.1, t: 60, crown: who.crown,
    });
    $('talk-name').textContent = who.name;
    $('talk-text').textContent = line[1];
  }
  $('talk-next').textContent = queue.length ? 'Suite' : 'C’est parti';
}

export function talk(lines, done) {
  queue = lines.slice();
  finished = done;
  $('talk').hidden = false;
  showLine();
  $('talk-next').focus();
}

export function introLines(level) {
  const gifts = [level.gives, level.also].filter(Boolean);
  return [...level.intro, ...gifts.map((id) => ['weapon', id])];
}

$('talk-next').addEventListener('click', showLine);
$('talk-skip').addEventListener('click', () => {
  queue = [];
  showLine();
});

/* ---------- End of level ---------- */

export function rulesList(level, stars) {
  return starRules(level).map((rule, i) => `
    <li class="${stars?.[i] ? 'won' : ''}">${STAR}<span>${rule}</span></li>`)
    .join('');
}

export function objective(level, game) {
  if (level.goal === 'bugs') {
    const n = game.objects.filter((o) => o.kind === 'bug').length;
    return `Pucerons restants : ${n}`;
  }
  if (level.goal === 'foes') {
    const n = game.units.filter((u) => u.team === 1 && u.hp > 0).length;
    return `Navets à éliminer : ${n}`;
  }
  return GOALS.reach;
}

export const stockText = (game) => WEAPONS
  .filter((w) => game.ammo[0][w.id] > 0 && game.ammo[0][w.id] !== Infinity)
  .map((w) => `${w.name} × ${game.ammo[0][w.id]}`).join(', ');
