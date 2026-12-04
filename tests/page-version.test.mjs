import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { initializePageVersion, probeInterval, probeSlots } from '../scripts/page-version.mjs';

const latest = { revision: '0123456789ab', builtAt: 200 };
const root = 'https://example.test/train-puzzles/';

function open(path, { released = false, builtAt = 100, page = 'bridge.html', languages = ['fr-FR'], preference = null } = {}) {
  const url = new URL(path, root), requests = [], redirects = [], canonical = [];
  const document = new EventTarget(), window = new EventTarget();
  document.querySelector = () => ({});
  const config = { revision: released ? latest.revision : 'aaaaaaaaaaaa', builtAt, page, released, slots: probeSlots, interval: probeInterval, languageKey: 'locale' };
  runInNewContext(`(${initializePageVersion})(${JSON.stringify(config)})`, {
    URL, document, window, AbortController, setTimeout, clearTimeout, navigator: { languages }, localStorage: { getItem: () => preference },
    location: { href: url.href, search: url.search, hash: url.hash, replace: value => redirects.push(value.href) },
    history: { state: null, replaceState: (state, title, value) => canonical.push(value.href) },
    fetch: (url, options) => {
      requests.push([url.pathname, options.cache]);
      return Promise.resolve({ ok: true, json: () => Promise.resolve(latest) });
    }
  });
  return { document, window, requests, redirects, canonical };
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
