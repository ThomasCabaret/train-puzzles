import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { campaignLevels } from '../model/campaign-levels.js';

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
const revision = digest.digest('hex').slice(0, 12);

// Relative imports do not inherit their entry script's query string.
// Stamp each import so a fresh page cannot load a cached scene or model.
const imports = /(\b(?:from\s+|import\s*(?:\(\s*)?))(['"])(\.\.?\/[^'"?\s]+\.js)\2/g;
const attributes = /((?:href|src)=["'])(\.\/(?:assets|src)\/[^'"?\s]+)(?=["'])/g;
await Promise.all(files.map(async ([path, content]) => {
  const target = join('dist', path);
  let output = content;
  if (path.endsWith('.html')) output = content.toString('utf8').replace(attributes, `$1$2?v=${revision}`);
  if (path.endsWith('.js')) output = content.toString('utf8').replace(imports, `$1$2$3?v=${revision}$2`);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, output);
}));
await writeFile('dist/.nojekyll', '');
console.log(`Build statique ${revision} créé dans dist/.`);
