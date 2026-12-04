import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { gridCatalog } from '../model/grid-catalog.js';
import { levelDifficulty, puzzlePaths } from '../model/level-difficulty.js';
import { stockStyle } from '../presentation/scene.js';
import { localizePage } from '../scripts/localize-html.mjs';
import { missingTranslations } from '../scripts/translation-coverage.mjs';
import { translate } from '../src/i18n.js';

test('Les messages JavaScript et les noms tirés du catalogue ont une traduction', async () => {
  assert.deepEqual(await missingTranslations(), []);
  const labels = Object.values(gridCatalog).flatMap(puzzle => Object.values(puzzle.labels || {}));
  labels.push(...Object.values(stockStyle).map(vehicle => vehicle.label));
  for (const label of labels) assert.doesNotThrow(() => translate('en', label, {}, { strict: true }));
});

test('Toutes les pages statiques et la navigation sont générées dans les deux langues', async () => {
  for (const path of (await readdir('.')).filter(path => path.endsWith('.html'))) {
    const source = await readFile(path, 'utf8');
    for (const locale of ['fr', 'en']) {
      const output = localizePage(source, locale, locale);
      assert.match(output, new RegExp(`<html lang="${locale}" data-locale-path="${locale}">`));
      if (path === 'classic.html') continue;
      const nav = output.match(/<nav class="puzzle-nav"[^>]+>(.*?)<\/nav>/s)[1];
      assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(match => match[1]), puzzlePaths);
    }
  }
});

test('La difficulté occupe les six crans et les variantes restent consécutives', () => {
  assert.deepEqual(puzzlePaths.slice(0, 3), ['./crossing-one.html', './crossing.html', './crossing-three.html']);
  assert.equal(puzzlePaths.indexOf('./school-triangle.html'), puzzlePaths.indexOf('./school.html') + 1);
  assert.equal(levelDifficulty['crossing-one'], 1);
  for (const id of ['crossing-two', 'crossing-three', 'bridge']) assert.equal(levelDifficulty[id], 2);
  assert.equal(levelDifficulty['triangle-deux-wagons'], 6);
  assert.deepEqual([...new Set(Object.values(levelDifficulty))].sort(), [1, 2, 3, 4, 5, 6]);
});
