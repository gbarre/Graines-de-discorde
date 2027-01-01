// Evacuation screens: level list, job bar and counters.
import { G } from './game.js';
import {
  ROLES, assign, evacStars, roleById, startEvac, walking,
} from './evac.js';
import { EVAC, PARTS } from './evaclevels.js';
import { LEVELS_OF } from './evacgen.js';
import { TrackedWorld } from './tracked.js';
import { drawRole } from './render.js';
import { starRow } from './storyui.js';

const $ = (id) => document.getElementById(id);
export const evacTotal = EVAC.length;
export const evacNext = (progress) => {
  const i = EVAC.findIndex((l) => !progress[l.id]);
  return i < 0 ? 0 : i;
};

function icon(canvas, id) {
  canvas.width = 96;
  canvas.height = 96;
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  c.translate(24, 24);
  c.scale(1.35, 1.35);
  drawRole(c, id);
}

// Presents the job seen for the first time, without giving the solution.
export function evacBrief(index) {
  if (index === 0) return 'Choisissez un métier en bas, puis touchez une pousse';
  if (index === EVAC.findIndex((l) => l.weeds?.length)) {
    return 'Les orties piquent ! Un bâtisseur permet de passer par-dessus.';
  }
  const known = EVAC.slice(0, index).flatMap((l) => Object.keys(l.roles));
  const fresh = Object.keys(EVAC[index].roles).find((id) => !known.includes(id));
  if (!fresh) return 'Figez le temps pour réfléchir, glissez pour regarder autour';
  const { name, desc } = roleById(fresh);
  return `${name} : ${desc} Le temps figé aide à viser.`;
}

export function paintEvac(progress, rank, cleared) {
  const now = evacNext(progress);
  const stars = EVAC.reduce(
    (n, l) => n + (progress[l.id] || []).filter(Boolean).length, 0,
  );
  $('story-sum').textContent = `${stars} étoiles sur ${EVAC.length * 3}`;
  const cards = EVAC.map((l, i) => {
    const open = i === 0 || progress[EVAC[i - 1].id];
    return `<li><button type="button" id="ev-${l.id}" data-level="${i}"
      class="${i === now ? 'now' : ''}" ${open ? '' : 'disabled'}>
      <canvas aria-hidden="true"></canvas>
      <span><b>${i + 1}. ${open ? l.name : 'Niveau verrouillé'}</b>
      <small>${l.need} à sauver sur ${l.total}</small></span>
      ${starRow(progress[l.id])}</button></li>`;
  });
  $('chapters').innerHTML = `<section>
    <p class="brief">Les jeunes pousses marchent toutes seules, droit devant.
    Donnez-leur des métiers pour les mener à la serre.</p>
    <form id="wild"><h3>Sans fin</h3>
    <p>Une graine, un niveau. Un robot vérifie qu’on peut sauver tout le monde.
    ${cleared ? `Réussis : ${cleared}.` : ''}</p>
    <fieldset><legend>Difficulté</legend>${LEVELS_OF.map((l, i) => `<label>
      <input type="radio" name="rank" id="rank-${i}" value="${i}"
      ${i === rank ? 'checked' : ''}><span>${l.name}</span></label>`).join('')}
    </fieldset>
    <label for="wild-seed">Graine, ou rien pour tirer au hasard</label>
    <div class="row"><input id="wild-seed" maxlength="28" spellcheck="false"
      autocapitalize="off" autocomplete="off">
    <button type="submit" class="main">Jouer</button></div></form></section>${
  PARTS.map(([title, from], p) => `<section><h3>${title}</h3><ol>${
    cards.slice(from, PARTS[p + 1]?.[1]).join('')}</ol></section>`).join('')}`;
  $('chapters').querySelectorAll('li canvas').forEach((canvas, i) => {
    if (i === 0 || progress[EVAC[i - 1].id]) {
      icon(canvas, Object.keys(EVAC[i].roles).at(-1));
    }
  });
}

export function openEvac(index, made) {
  const l = made || EVAC[index];
  startEvac(new TrackedWorld(`evacuation-${l.id}`, l), l);
  $('jobs').innerHTML = ROLES.filter((r) => l.roles[r.id]).map((r, i) => `
    <button type="button" id="job-${r.id}" data-role="${r.id}">
    <canvas aria-hidden="true"></canvas><span>${r.name}</span><i></i>
    <kbd>${i + 1}</kbd></button>`).join('');
  $('jobs').className = ['', 'many', 'full'][
    Math.max(0, $('jobs').children.length - 4)];
  for (const b of $('jobs').children) {
    icon(b.querySelector('canvas'), b.dataset.role);
  }
  pickRole(G.evac.role, false);
}

export function pickRole(id, tell = true) {
  if (!id || !(id in G.evac.stock)) return;
  G.evac.role = id;
  if (tell) G.say(roleById(id).desc);
}

export function pickRoleAt(n) {
  pickRole($('jobs').children[n]?.dataset.role);
}

// Gives the chosen job to the closest sprout that can take it.
export function tapSprout(x, y, reach) {
  const e = G.evac;
  const near = e.list
    .map((s) => ({ s, d: Math.hypot(s.x - x, s.y - 9 - y) }))
    .filter((o) => o.d < reach)
    .sort((a, b) => a.d - b.d);
  if (!near.length) return;
  const planted = near[0].s.state === 'plante' ? near[0] : null;
  const ready = planted || near.find((o) => o.s.state === 'walk') || near[0];
  const problem = assign(ready.s, e.role);
  if (problem) G.say(problem);
  else if (ready.s.next) G.say(`${roleById(e.role).name} réservé pour la suite`);
}

export function evacHud(paused, fast) {
  const e = G.evac;
  e.frozen = paused;
  $('ev-frozen').hidden = !paused || e.done;
  $('ev-name').textContent = e.level.name;
  $('ev-saved').textContent = `À l’abri : ${e.saved}/${e.level.need}`;
  $('ev-rest').textContent = `${walking(e)} en route${
    e.lost ? `, ${e.lost} perdue${e.lost > 1 ? 's' : ''}` : ''}`;
  for (const b of $('jobs').children) {
    const n = e.stock[b.dataset.role];
    b.querySelector('i').textContent = n;
    b.classList.toggle('spent', !n);
    b.setAttribute('aria-pressed', String(b.dataset.role === e.role));
  }
  $('ev-pause').setAttribute('aria-pressed', String(paused));
  $('ev-fast').setAttribute('aria-pressed', String(fast));
  $('ev-stop').hidden = e.saved < e.level.need || e.done;
}

export const evacResult = () => ({
  won: G.evac.saved >= G.evac.level.need,
  stars: evacStars(G.evac),
});
