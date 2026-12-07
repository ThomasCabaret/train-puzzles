import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promotedLevels } from '../model/preview-levels.js';
import { puzzlePath, puzzlePaths } from '../model/level-difficulty.js';
import { initializePageVersion, recoverMissingRelease, probeInterval, probeSlots, releaseFallbackKey } from './page-version.mjs';
import { startGamePage } from './page-startup.mjs';
import { localizePage } from './localize-html.mjs';
import { puzzlePages } from './puzzle-pages.mjs';
import { languagePreferenceKey } from '../src/i18n.js';
import { tutorialPreferenceKey, tutorialQuery } from '../src/tutorial.js';

const previewRoot = 'essais/';
const goatCounterSite = (process.env.GOATCOUNTER_SITE ?? '').trim().toLowerCase();
if (goatCounterSite && !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(goatCounterSite)) {
  throw Error('GOATCOUNTER_SITE doit contenir le nom du compte GoatCounter, sans URL.');
}
const previewIndex = `${previewRoot}index.html`;
const previewRedirects = Object.values(promotedLevels).map(({ id }) =>
  [`${previewRoot}${id}.html`, `../${puzzlePath(id).slice(2)}`]);
const pages = [...puzzlePages.keys(), 'classic.html', previewIndex];
const template = await readFile(new URL('../templates/puzzle.html', import.meta.url));
const roots = ['assets', 'src', 'model', 'presentation'];
const assets = (await Promise.all(roots.map(async root => {
  const entries = await readdir(root, { withFileTypes: true, recursive: true });
  return entries.filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name));
}))).flat().sort();
const files = await Promise.all([...pages, ...assets].map(async path => [
  path, puzzlePages.has(path) ? template : await readFile(path)
]));
const locales = ['', 'fr', 'en'];
const localizedPages = new Map(files.filter(([path]) => path.endsWith('.html')).map(([path, content]) => [
  path, locales.map(locale => localizePage(content.toString(), locale || 'fr', locale, {
    preview: path.startsWith(previewRoot), puzzle: puzzlePages.get(path), goatCounterSite
  }))
]));
const digest = createHash('sha256').update(goatCounterSite).update('\0');
for (const [path, content] of files) digest.update(path.replaceAll('\\', '/')).update('\0').update(content).update('\0');
for (const name of ['build', 'page-version', 'page-startup', 'localize-html', 'puzzle-pages']) {
  digest.update(await readFile(new URL(`./${name}.mjs`, import.meta.url)));
}
const revision = digest.digest('hex').slice(0, 12);
const builtAt = Date.now(), release = `releases/${revision}`;

// The CDN can reuse entries across query strings. Fingerprint actual paths
// for new pages and keep root assets for pages cached before this change.
const imports = /(\b(?:from\s+|import\s*(?:\(\s*)?))(['"])(\.\.?\/[^'"?\s]+\.js)\2/g;
const attributes = /((?:href|src)=["'])\.\/((?:assets|src)\/[^'"?\s]+)(?=["'])/g;
function versionedPage(content, page, locale, released) {
  const localizedPage = locale ? `${locale}/${page}` : page;
  const directory = localizedPage.slice(0, localizedPage.lastIndexOf('/') + 1);
  const depth = localizedPage.split('/').length - 1;
  const config = { revision, builtAt, page: localizedPage, released, slots: probeSlots, interval: probeInterval,
    languageKey: languagePreferenceKey, fallbackKey: releaseFallbackKey,
    tutorial: page === 'index.html' ? { key: tutorialPreferenceKey, query: tutorialQuery, firstPuzzle: puzzlePaths[0].slice(2) } : undefined };
  const assetPath = '../'.repeat(depth) || './';
  const base = released ? `\n  <base href="${'../'.repeat(depth + 2)}${directory}">` : '';
  const startup = puzzlePages.has(page) ? `
  <style>html[data-game-starting] { background: #101010; color-scheme: dark; } html[data-game-starting] body { visibility: hidden; }</style>
  <script>(${startGamePage})();</script>` : '';
  return content.replace(attributes, `$1${assetPath}${release}/$2`)
    .replace('<meta charset="utf-8">', `<meta charset="utf-8">${base}${startup}\n  <script>(${initializePageVersion})(${JSON.stringify(config)});</script>`);
}

// A local rebuild must serve the same set of files as a fresh Pages deploy.
// Only clear the dedicated output directory at the resolved project root.
const project = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const output = join(project, 'dist');
const previous = await lstat(output).catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
if (previous) {
  if (!previous.isDirectory() || await realpath(output) !== output) throw Error(`Répertoire de sortie inattendu : ${output}`);
  await rm(output, { recursive: true });
}

async function write(path, content) {
  const target = join(output, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

await Promise.all(files.map(async ([path, content]) => {
  const published = join(release, path);
  if (path.endsWith('.html')) {
    for (const [index, locale] of locales.entries()) {
      const localized = localizedPages.get(path)[index];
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
for (const [path, destination] of previewRedirects) {
  const redirect = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${destination}"><a href="${destination}">Les Aiguilleurs</a>\n`;
  await Promise.all(locales.map(locale => write(join(locale, path), redirect)));
}
const marker = JSON.stringify({ revision, builtAt }) + '\n';
await Promise.all(Array.from({ length: probeSlots }, (_, slot) => write(`version/${slot}.json`, marker)));
await write('404.html', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page introuvable / Page not found</title><style>:root{color-scheme:dark;background:#101010;color:#eee}</style>
<script>(${recoverMissingRelease})(${JSON.stringify([...pages, ...previewRedirects.map(([path]) => path)])}, ${JSON.stringify(releaseFallbackKey)});</script>
<main><p lang="fr">Page introuvable.</p><p lang="en">Page not found.</p></main>\n`);
await writeFile(join(output, '.nojekyll'), '');
console.log(`Build statique ${revision} créé dans dist/.`);
