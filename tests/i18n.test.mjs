import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { gridCatalog } from '../model/grid-catalog.js';
import { previewLevels, promotedLevels } from '../model/preview-levels.js';
import { levelDifficulty, puzzlePath, puzzlePaths } from '../model/level-difficulty.js';
import { stockStyle } from '../presentation/scene.js';
import { localizePage } from '../scripts/localize-html.mjs';
import { puzzlePages } from '../scripts/puzzle-pages.mjs';
import { missingTranslations } from '../scripts/translation-coverage.mjs';
import { translate } from '../src/i18n.js';

test('Les messages JavaScript et les noms tirés du catalogue ont une traduction', async () => {
  assert.deepEqual(await missingTranslations(), []);
  const labels = Object.values(gridCatalog).flatMap(puzzle => Object.values(puzzle.labels || {}));
  labels.push(...Object.values(stockStyle).map(vehicle => vehicle.label));
  for (const label of labels) assert.doesNotThrow(() => translate('en', label, {}, { strict: true }));
});

test('Toutes les pages statiques et la navigation sont générées dans les deux langues', async () => {
  const [template, classic] = await Promise.all(['templates/puzzle.html', 'classic.html'].map(path => readFile(path, 'utf8')));
  const pages = [...puzzlePages].filter(([path]) => !path.startsWith('essais/'));
  for (const [path, puzzle] of [...pages, ['classic.html', undefined]]) {
    for (const locale of ['fr', 'en']) {
      const output = localizePage(puzzle ? template : classic, locale, locale, { puzzle });
      assert.match(output, new RegExp(`<html lang="${locale}" data-locale-path="${locale}">`));
      for (const id of Object.keys(previewLevels)) assert(!output.includes(`${id}.html`));
      assert(!output.includes('name="robots"'));
      if (path === 'classic.html') continue;
      const nav = output.match(/<nav class="puzzle-nav"[^>]+>(.*?)<\/nav>/s)[1];
      assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(match => match[1]), puzzlePaths);
      if (path === 'index.html') {
        assert(output.includes(`id="tutorial-play" href="${puzzlePaths[0]}"`));
        assert(output.includes('class="portrait-objective"'));
      }
      else {
        assert(output.includes(`<h1>${translate(locale, puzzle.title, {}, { strict: true })}</h1>`));
        assert(output.includes(translate(locale, puzzle.objective, {}, { strict: true })));
        assert(!output.includes('id="tutorial-play"'));
        assert.equal(output.includes('class="desktop-objective"'), Boolean(puzzle.portraitObjective));
        if (puzzle.portraitObjective) {
          assert(output.includes(translate(locale, puzzle.portraitObjective, {}, { strict: true })));
        }
        const index = puzzlePaths.indexOf(`./${path}`);
        const sequence = output.match(/<nav class="puzzle-sequence"[^>]+>(.*?)<\/nav>/s)[1];
        assert.deepEqual([...sequence.matchAll(/href="([^"]+)"/g)].map(match => match[1]),
          [puzzlePaths[index - 1], puzzlePaths[index + 1]].filter(Boolean));
      }
    }
  }
});

test('Le parcours commence par le tri, intercale le pont et se termine par Railway to Hell', () => {
  assert.deepEqual(puzzlePaths.slice(0, 5), ['./tri-quatre-wagons.html', './crossing-one.html', './crossing.html', './bridge.html', './crossing-three.html']);
  assert.equal(puzzlePaths.at(-1), './railway-to-hell.html');
  assert.equal(puzzlePaths.indexOf('./school-triangle.html'), puzzlePaths.indexOf('./school.html') + 1);
  assert.equal(levelDifficulty['crossing-one'], 1);
  assert.equal(levelDifficulty['tri-quatre-wagons'], 1);
  for (const id of ['crossing-two', 'crossing-three', 'bridge']) assert.equal(levelDifficulty[id], 2);
  assert.equal(levelDifficulty['triangle-deux-wagons'], 6);
  assert.deepEqual([...new Set(Object.values(levelDifficulty))].sort(), [1, 2, 3, 4, 5, 6]);
});

test('La mesure d’audience est facultative et exclut le catalogue en essai', async () => {
  const template = await readFile('templates/puzzle.html', 'utf8');
  const puzzle = puzzlePages.get('bridge.html');
  const options = { puzzle, goatCounterSite: 'test-site' };
  const configured = localizePage(template, 'en', 'en', options);
  assert.match(configured, /data-goatcounter-site="test-site"/);
  assert.match(configured, /<span id="audience-note">.*Cookie-free analytics/);
  const previewPuzzle = puzzlePages.get('essais/triangle-trois-tiroirs.html');
  for (const disabled of [{ puzzle }, { ...options, puzzle: previewPuzzle, preview: true }]) {
    const output = localizePage(template, 'fr', 'fr', disabled);
    assert.doesNotMatch(output, /data-goatcounter-site/);
    assert.match(output, /id="audience-note" hidden/);
  }
});

test('Le parcours des essais dispose des deux langues et reste séparé du catalogue', async () => {
  const index = await readFile('essais/index.html', 'utf8');
  const template = await readFile('templates/puzzle.html', 'utf8');
  const previewPaths = Object.keys(previewLevels).map(id => `./${id}.html`);
  const linksIn = (html, nav) => [...html.match(new RegExp(`<nav class="${nav}"[^>]+>(.*?)</nav>`, 's'))[1]
    .matchAll(/href="([^"]+)"/g)].map(match => match[1]);
  for (const locale of ['fr', 'en']) {
    const list = localizePage(index, locale, locale, { preview: true });
    assert(list.includes('name="robots" content="noindex"'));
    assert.deepEqual(linksIn(list, 'puzzle-nav'), previewPaths);
    for (const [id, puzzle] of Object.entries(previewLevels)) {
      const output = localizePage(template, locale, locale, { preview: true, puzzle: puzzlePages.get(`essais/${id}.html`) });
      assert(output.includes('name="robots" content="noindex"'));
      assert(output.includes(`data-puzzle="${id}"`));
      assert(output.includes(`<h1>${translate(locale, puzzle.title, {}, { strict: true })}</h1>`));
      assert(output.includes(`href="./${id}.html" aria-current="page"`));
      const i = previewPaths.indexOf(`./${id}.html`);
      assert.deepEqual(linksIn(output, 'puzzle-nav'), previewPaths);
      assert.deepEqual(linksIn(output, 'puzzle-sequence'), [previewPaths[i - 1], previewPaths[i + 1]].filter(Boolean));
    }
    for (const [id, puzzle] of Object.entries(promotedLevels)) {
      const output = localizePage(template, locale, locale, { puzzle: puzzlePages.get(puzzlePath(id).slice(2)) });
      assert(!output.includes('name="robots"'));
      assert(output.includes(`data-puzzle="${id}"`));
      assert(output.includes(`<h1>${translate(locale, puzzle.title, {}, { strict: true })}</h1>`));
      assert(output.includes(`href="${puzzlePath(id)}" aria-current="page"`));
      assert.deepEqual(linksIn(output, 'puzzle-nav'), puzzlePaths);
      const index = puzzlePaths.indexOf(puzzlePath(id));
      assert.deepEqual(linksIn(output, 'puzzle-sequence'), [puzzlePaths[index - 1], puzzlePaths[index + 1]].filter(Boolean));
    }
  }
});
