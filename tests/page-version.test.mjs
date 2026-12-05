import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { initializePageVersion, recoverMissingRelease, probeInterval, probeSlots, releaseFallbackKey } from '../scripts/page-version.mjs';

const latest = { revision: '0123456789ab', builtAt: 200 };
const root = 'https://example.test/train-puzzles/';

function open(path, { released = false, builtAt = 100, page = 'bridge.html', languages = ['fr-FR'], preference = null, tutorialDismissed = false } = {}) {
  const url = new URL(path, root), requests = [], redirects = [], canonical = [], navigations = [];
  const document = new EventTarget(), window = new EventTarget();
  document.querySelector = () => ({});
  const config = { revision: released ? latest.revision : 'aaaaaaaaaaaa', builtAt, page, released, slots: probeSlots, interval: probeInterval,
    languageKey: 'locale', fallbackKey: releaseFallbackKey,
    tutorial: /^(?:(?:fr|en)\/)?index\.html$/.test(page) ? { key: 'dismissed', query: 'tutorial', firstPuzzle: 'crossing-one.html' } : undefined };
  runInNewContext(`(${initializePageVersion})(${JSON.stringify(config)})`, {
    URL, document, window, AbortController, setTimeout, clearTimeout, navigator: { languages },
    localStorage: { getItem: key => key === 'dismissed' ? tutorialDismissed ? '1' : null : preference },
    location: { href: url.href, search: url.search, hash: url.hash, replace: value => redirects.push(value.href), assign: value => navigations.push(value.href) },
    history: { state: null, replaceState: (state, title, value) => canonical.push(value.href) },
    fetch: (url, options) => {
      requests.push([url.pathname, options.cache]);
      return Promise.resolve({ ok: true, json: () => Promise.resolve(latest) });
    }
  });
  return { document, window, requests, redirects, canonical, navigations };
}

test('Un chargement périmé demande la nouvelle version du même puzzle', async () => {
  const tab = open('bridge.html?vue=jeu#position');
  await setImmediate();
  assert.deepEqual(tab.redirects, [root + 'releases/0123456789ab/bridge.html?vue=jeu#position']);
  assert.match(tab.requests[0][0], /^\/train-puzzles\/version\/\d+\.json$/);
  assert.equal(tab.requests[0][1], 'no-store');
});

test('La première visite choisit la première langue prise en charge', () => {
  const tab = open('?mode=jeu#objectif', { page: 'index.html', languages: ['de-DE', 'en-GB', 'fr-FR'] });
  assert.deepEqual(tab.redirects, [root + 'en/?mode=jeu#objectif']);
  assert.equal(tab.requests.length, 0);
});

test('Le choix conservé prime sur le navigateur et une adresse localisée est explicite', async () => {
  const french = open('bridge.html', { preference: 'fr', languages: ['en-GB'], builtAt: 300 });
  const english = open('bridge.html#objectif', { preference: 'en', languages: ['fr-FR'] });
  const explicit = open('en/bridge.html', { page: 'en/bridge.html', preference: 'fr', builtAt: 300 });
  await setImmediate();
  assert.deepEqual(french.redirects, []);
  assert.deepEqual(english.redirects, [root + 'en/bridge.html#objectif']);
  assert.deepEqual(explicit.redirects, []);
});

test('Les liens localisés restent dans leur langue après une mise à jour', async () => {
  const ordinary = open('en/bridge.html?replay=1', { page: 'en/bridge.html' });
  const updated = open('releases/0123456789ab/en/bridge.html?replay=1', { page: 'en/bridge.html', released: true });
  await setImmediate();
  assert.match(ordinary.requests[0][0], /^\/train-puzzles\/version\/\d+\.json$/);
  assert.deepEqual(ordinary.redirects, [root + 'releases/0123456789ab/en/bridge.html?replay=1']);
  assert.deepEqual(updated.canonical, [root + 'en/bridge.html?replay=1']);
});

test('L’accueil propose le tutoriel jusqu’à ce que le joueur le passe', async () => {
  const first = open('', { page: 'index.html', builtAt: 300 });
  const returning = open('fr/', { page: 'fr/index.html', tutorialDismissed: true });
  const english = open('index.html', { page: 'index.html', preference: 'en', tutorialDismissed: true });
  const selected = open('fr/index.html?tutorial=1', { page: 'fr/index.html', tutorialDismissed: true, builtAt: 300 });
  await setImmediate();
  assert.deepEqual(first.redirects, []);
  assert.deepEqual(returning.redirects, [root + 'fr/crossing-one.html']);
  assert.deepEqual(english.redirects, [root + 'en/crossing-one.html']);
  assert.deepEqual(selected.redirects, []);
});

test('Les essais conservent leur chemin à l’ouverture et après une mise à jour', async () => {
  const bare = open('essais?source=partage', { page: 'essais/index.html' });
  const english = open('essais/?source=partage', { page: 'essais/index.html', preference: 'en', tutorialDismissed: true });
  const stable = open('fr/essais/tri-en-chicane.html', { page: 'fr/essais/tri-en-chicane.html' });
  const released = open('releases/0123456789ab/fr/essais/?source=partage', { page: 'fr/essais/index.html', released: true });
  await setImmediate();
  assert.deepEqual(bare.redirects, [root + 'essais/?source=partage']);
  assert.deepEqual(english.redirects, [root + 'en/essais/?source=partage']);
  assert.deepEqual(stable.redirects, [root + 'releases/0123456789ab/fr/essais/tri-en-chicane.html']);
  assert.match(stable.requests[0][0], /^\/train-puzzles\/version\/\d+\.json$/);
  assert.deepEqual(released.canonical, [root + 'fr/essais/?source=partage']);
});

test('La version affichée reste en place si le cache est en retard ou si le joueur agit', async () => {
  const recent = open('bridge.html', { builtAt: 300 });
  const active = open('bridge.html');
  active.document.dispatchEvent(new Event('pointerdown'));
  await setImmediate();
  assert.deepEqual(recent.redirects, []);
  assert.deepEqual(active.redirects, []);
});

test('L’arrivée versionnée restitue l’adresse stable et le retour historique vérifie la version', async () => {
  const tab = open('releases/0123456789ab/?mode=jeu#objectif', { released: true, page: 'index.html' });
  assert.deepEqual(tab.canonical, [root + '?mode=jeu#objectif']);
  assert.equal(tab.requests.length, 0);
  tab.window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  await setImmediate();
  assert.equal(tab.requests.length, 1);
  assert.deepEqual(tab.redirects, []);
});

test('Un clic ordinaire garde la version et la langue pendant la navigation', () => {
  for (const directory of ['en/', 'en/essais/']) {
    const page = directory + 'index.html';
    const tab = open(`releases/0123456789ab/${page}`, { page, released: true });
    function click(href, props = {}) {
      const event = Object.assign(new Event('click', { cancelable: true }), { button: 0, ...props });
      const link = { getAttribute: () => href, hasAttribute: () => false };
      Object.defineProperty(event, 'target', { value: { closest: () => link } });
      return tab.window.dispatchEvent(event);
    }
    assert.equal(click('./school.html?mode=jeu#objectif'), false);
    assert.equal(click('./school.html', { ctrlKey: true }), true);
    assert.equal(click('https://example.test/other.html'), true);
    assert.deepEqual(tab.navigations, [root + `releases/0123456789ab/${directory}school.html?mode=jeu#objectif`]);
    assert.deepEqual(tab.requests, []);
  }
});

test('Une version retirée revient à l’adresse stable sans redemander le fichier manquant', async () => {
  const redirects = [];
  const run = path => runInNewContext(`(${recoverMissingRelease})(['bridge.html', 'essais/index.html'], '${releaseFallbackKey}')`, {
    URL, location: { href: root + path, replace: value => redirects.push(value.href) }
  });
  run('releases/0123456789ab/en/bridge.html?mode=jeu#objectif');
  run('releases/0123456789ab/en/not-a-level.html');
  run('releases/0123456789ab/en/essais/');
  assert.deepEqual(redirects, [
    root + `en/bridge.html?mode=jeu&${releaseFallbackKey}=0123456789ab#objectif`,
    root + `en/essais/?${releaseFallbackKey}=0123456789ab`
  ]);
  const tab = open(redirects[0], { page: 'en/bridge.html' });
  await setImmediate();
  assert.deepEqual(tab.canonical, [root + 'en/bridge.html?mode=jeu#objectif']);
  assert.deepEqual(tab.redirects, []);
});
