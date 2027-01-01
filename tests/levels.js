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
  // A battle first: aim, fire, and let the explosion play in 2.5D.
  await page.reload();
  await page.click('#play');
  try {
    await page.waitForFunction(() => (
      window.partie.phase === 'play' && window.partie.side === 0
    ), null, { timeout: 90000 });
    await page.keyboard.press('Space', { delay: 300 });
    await page.waitForFunction(() => (
      window.partie.fx.some((f) => f.type === 'flash')
        || window.partie.phase === 'settle'
    ), null, { timeout: 60000 });
  } catch {
    errors.push('La bataille ne se déroule pas en 2,5D');
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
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
