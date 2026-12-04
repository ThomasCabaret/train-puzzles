import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { campaignLevels } from '../model/campaign-levels.js';
import { initializePageVersion, recoverMissingRelease, probeInterval, probeSlots, releaseFallbackKey } from './page-version.mjs';
import { localizePage } from './localize-html.mjs';
import { languagePreferenceKey } from '../src/i18n.js';
import { portraitQuery } from '../src/portrait-layout.js';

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
digest.update(await readFile(new URL('./localize-html.mjs', import.meta.url)));
const revision = digest.digest('hex').slice(0, 12);
const builtAt = Date.now(), release = `releases/${revision}`;

// The CDN can reuse entries across query strings. Fingerprint actual paths
// for new pages and keep root assets for pages cached before this change.
const imports = /(\b(?:from\s+|import\s*(?:\(\s*)?))(['"])(\.\.?\/[^'"?\s]+\.js)\2/g;
const attributes = /((?:href|src)=["'])\.\/((?:assets|src)\/[^'"?\s]+)(?=["'])/g;
function versionedPage(content, page, locale, released) {
  const localePath = locale ? `${locale}/` : '';
  const config = { revision, builtAt, page: localePath + page, released, slots: probeSlots, interval: probeInterval,
    languageKey: languagePreferenceKey, fallbackKey: releaseFallbackKey };
  const assetPath = locale ? '../' : './';
  const base = released ? `\n  <base href="../../${locale ? `../${localePath}` : ''}">` : '';
  const portraitStartup = page === 'classic.html' ? '' : `
  <style>@media ${portraitQuery} { html[data-game-starting] { background: #101010; color-scheme: dark; } html[data-game-starting] body { visibility: hidden; } }</style>
  <script>document.documentElement.setAttribute('data-game-starting', '');
  window.addEventListener('load', () => document.documentElement.removeAttribute('data-game-starting'), { once: true });</script>`;
  return content.replace(attributes, `$1${assetPath}${release}/$2`)
    .replace('<meta charset="utf-8">', `<meta charset="utf-8">${base}${portraitStartup}\n  <script>(${initializePageVersion})(${JSON.stringify(config)});</script>`);
}

async function write(path, content) {
  const target = join('dist', path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

await Promise.all(files.map(async ([path, content]) => {
  const published = join(release, path);
  if (path.endsWith('.html')) {
    for (const locale of ['', 'fr', 'en']) {
      const localized = localizePage(content.toString(), locale || 'fr', locale);
      await Promise.all([
        write(join(locale, path), versionedPage(localized, path, locale, false)),
        write(join(release, locale, path), versionedPage(localized, path, locale, true))
      ]);
    }
  } else {
    const legacy = path.endsWith('.js') ? content.toString('utf8').replace(imports, `$1$2$3?v=${revision}$2`) : content;
    await Promise.all([write(path, legacy), write(published, content)]);
  }
}));
const marker = JSON.stringify({ revision, builtAt }) + '\n';
await Promise.all(Array.from({ length: probeSlots }, (_, slot) => write(`version/${slot}.json`, marker)));
await write('404.html', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page introuvable / Page not found</title><style>:root{color-scheme:dark;background:#101010;color:#eee}</style>
<script>(${recoverMissingRelease})(${JSON.stringify(pages)}, ${JSON.stringify(releaseFallbackKey)});</script>
<main><p lang="fr">Page introuvable.</p><p lang="en">Page not found.</p></main>\n`);
await writeFile('dist/.nojekyll', '');
console.log(`Build statique ${revision} créé dans dist/.`);
