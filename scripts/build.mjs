import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { campaignLevels } from '../model/campaign-levels.js';
import { initializePageVersion, probeInterval, probeSlots } from './page-version.mjs';

const pages = ['index.html', 'crossing-one.html', 'crossing.html', 'crossing-three.html', 'bridge.html', 'school.html', 'school-triangle.html',
  ...Object.keys(campaignLevels).map(id => `${id}.html`), 'classic.html'];
const roots = ['assets', 'src', 'model', 'presentation'];
const assets = (await Promise.all(roots.map(async root => {
  const entries = await readdir(root, { withFileTypes: true, recursive: true });
  return entries.filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name));
}))).flat().sort();
const files = await Promise.all([...pages, ...assets].map(async path => [path, await readFile(path)]));
const digest = createHash('sha256');
for (const [path, content] of files) digest.update(path.replaceAll('\\', '/')).update('\0').update(content).update('\0');
digest.update(await readFile(new URL('./build.mjs', import.meta.url)));
digest.update(await readFile(new URL('./page-version.mjs', import.meta.url)));
const revision = digest.digest('hex').slice(0, 12);
const builtAt = Date.now(), release = `releases/${revision}`;

// The CDN can reuse entries across query strings. Fingerprint actual paths
// for new pages and keep root assets for pages cached before this change.
const imports = /(\b(?:from\s+|import\s*(?:\(\s*)?))(['"])(\.\.?\/[^'"?\s]+\.js)\2/g;
const attributes = /((?:href|src)=["'])\.\/((?:assets|src)\/[^'"?\s]+)(?=["'])/g;
function versionedPage(content, page, released) {
  const config = { revision, builtAt, page, released, slots: probeSlots, interval: probeInterval };
  const base = released ? '\n  <base href="../../">' : '';
  return content.toString('utf8').replace(attributes, `$1./${release}/$2`)
    .replace('<meta charset="utf-8">', `<meta charset="utf-8">${base}\n  <script>(${initializePageVersion})(${JSON.stringify(config)});</script>`);
}

async function write(path, content) {
  const target = join('dist', path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

await Promise.all(files.map(async ([path, content]) => {
  const published = join(release, path);
  if (path.endsWith('.html')) {
    await Promise.all([write(path, versionedPage(content, path, false)), write(published, versionedPage(content, path, true))]);
  } else {
    const legacy = path.endsWith('.js') ? content.toString('utf8').replace(imports, `$1$2$3?v=${revision}$2`) : content;
    await Promise.all([write(path, legacy), write(published, content)]);
  }
}));
const marker = JSON.stringify({ revision, builtAt }) + '\n';
await Promise.all(Array.from({ length: probeSlots }, (_, slot) => write(`version/${slot}.json`, marker)));
await writeFile('dist/.nojekyll', '');
console.log(`Build statique ${revision} créé dans dist/.`);
