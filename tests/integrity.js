// Writes the import map of index.html: pinned Three.js files with their hashes.
// Run it again after changing the version of "three" in package.json.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

const base = 'node_modules/three';
const { version } = JSON.parse(await readFile(`${base}/package.json`, 'utf8'));
const cdn = `https://cdn.jsdelivr.net/npm/three@${version}/`;
const entry = 'build/three.module.js';
const integrity = {};

async function visit(file) {
  if (integrity[cdn + file]) return;
  const source = await readFile(join(base, file));
  const hash = createHash('sha384').update(source).digest('base64');
  integrity[cdn + file] = `sha384-${hash}`;
  const imports = source.toString().matchAll(/from\s*['"](\.[^'"]+)['"]/g);
  for (const [, path] of imports) {
    await visit(relative(base, join(base, dirname(file), path)));
  }
}

await visit(entry);
for (const name of ['models3d', 'view3d', 'terrain3d']) {
  const code = await readFile(`js/${name}.js`, 'utf8');
  for (const [, path] of code.matchAll(/from 'three\/addons\/([^']+)'/g)) {
    await visit(`examples/jsm/${path}`);
  }
}

const map = {
  imports: { three: cdn + entry, 'three/addons/': `${cdn}examples/jsm/` },
  integrity,
};
const tag = `<script type="importmap">\n${JSON.stringify(map, null, 2)}\n</script>`;
const page = await readFile('index.html', 'utf8');
const old = /<script type="importmap">[\s\S]*?<\/script>/;
await writeFile('index.html', old.test(page)
  ? page.replace(old, tag)
  : page.replace('<script type="module"', `${tag}\n<script type="module"`));
console.log(`Three.js ${version} : ${Object.keys(integrity).length} fichiers`);
