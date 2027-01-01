// Plays levels in a real browser: the page must start without error, and the
// robot must still clear every level it vouches for.
import { chromium } from 'playwright-core';
import { serve } from './serve.js';

const server = await serve(0);
const address = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  channel: 'chrome',
  // Runners have no graphics card: WebGL goes through the processor.
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const errors = [];

try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => errors.push(`Page : ${error.message}`));
  await page.goto(address);
  await page.waitForFunction(() => window.partie?.world);

  errors.push(...await page.evaluate(async () => {
    const { EVAC } = await import('/js/evaclevels.js');
    const { generate, robot } = await import('/js/evacgen.js');
    const { World } = await import('/js/world.js');
    const found = [];

    // Levels drawn by hand carry no task list: the robot skips them.
    const checked = EVAC.filter((level) => level.tasks);
    if (!checked.length) found.push('Aucun niveau à vérifier');
    for (const level of checked) {
      const { ok, used } = robot(level);
      if (!ok || used > level.par) found.push(`Niveau en échec : ${level.name}`);
    }
    for (let rank = 0; rank < 4; rank += 1) {
      for (let i = 0; i < 10; i += 1) {
        if (!generate(`test-${i}`, rank)) {
          found.push(`Graine sans niveau : test-${i}, difficulté ${rank}`);
        }
      }
    }
    const [a, b] = [new World('radis-4271'), new World('radis-4271')];
    if (!a.mask.every((value, i) => value === b.mask[i])) {
      found.push('Une même graine donne deux terrains différents');
    }
    return found;
  }));

  // The 2.5D view must load its pinned library and draw each setting.
  // THREE_LOCAL serves the library from node_modules, for work offline.
  if (process.env.THREE_LOCAL) {
    await page.route('https://cdn.jsdelivr.net/npm/three@*/**', (route) => {
      const [, file] = route.request().url().split(/three@[\d.]+\//);
      return route.fulfill({
        path: `node_modules/three/${file}`,
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    });
  }
  const levels = await page.evaluate(async () => {
    const { EVAC } = await import('/js/evaclevels.js');
    const done = Object.fromEntries(EVAC.map((l) => [l.id, [true, true, true]]));
    localStorage.setItem('graines-de-discorde', JSON.stringify({
      evac: done, relief: true, mute: true,
    }));
    return [0, 1, 2, 3, 4].map((t) => EVAC.findIndex((l) => l.theme === t));
  });
  // A battle first. Runners draw very slowly, so the test moves the game
  // forward itself and only waits for frames to be drawn.
  const drawn = async (label) => {
    try {
      const from = await page.evaluate(() => (
        Number(document.getElementById('relief').dataset.frames) || 0
      ));
      await page.waitForFunction((n) => (
        Number(document.getElementById('relief').dataset.frames) > n + 1
      ), from, { timeout: 60000 });
    } catch {
      errors.push(`Rien ne s'affiche en 2,5D : ${label}`);
    }
  };
  await page.goto('about:blank');
  await page.goto(`${address}#navet-1000`);
  await page.click('#play');
  await drawn('bataille');
  const weapons = await page.evaluate(async () => {
    const { WEAPONS, step } = await import('/js/game.js');
    const { partie } = window;
    for (let i = 0; i < 3000 && partie.phase !== 'play'; i += 1) step();
    return partie.phase === 'play' ? WEAPONS.map((w) => w.id) : [];
  });
  if (!weapons.length) errors.push('Le premier tour ne commence pas');
  for (const id of weapons) {
    await page.evaluate((weapon) => {
      window.partie.phase = 'play';
      window.partie.timer = 2700;
      window.partie.weapon = weapon;
    }, id);
    await drawn(`arme ${id}`);
  }
  const hit = await page.evaluate(async () => {
    const { explode, makeShot } = await import('/js/game.js');
    const { partie } = window;
    const count = () => partie.world.mask.reduce((n, v) => n + (v ? 1 : 0), 0);
    const before = count();
    partie.shots.push(makeShot('pasteque', partie.active, 0.3, 5));
    explode(partie.active.x + 60, partie.active.y + 30, 50, 10);
    return count() < before;
  });
  if (!hit) errors.push('L’explosion ne creuse pas le terrain');
  await drawn('explosion');
  for (const level of levels) {
    await page.reload();
    await page.click('#open-evac');
    await page.click(`[data-level="${level}"]`);
    try {
      await page.waitForFunction(() => (
        document.getElementById('relief').dataset.frames > 2
      ), null, { timeout: 60000 });
    } catch {
      errors.push(`La vue 2,5D ne s'affiche pas au niveau ${level + 1}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Tous les niveaux vérifiés sont réalisables.');
}
