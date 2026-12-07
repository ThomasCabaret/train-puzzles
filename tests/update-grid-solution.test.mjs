import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parse } from 'acorn';
import { updateGridSolution } from '../scripts/update-grid-solution.mjs';

test('Régénérer une solution conserve le reste du catalogue et ses imports', async () => {
  const source = await readFile(new URL('../model/grid-solutions.js', import.meta.url), 'utf8');
  const replacement = { maneuvers: 1, actions: [{ type: 'move', cells: [1] }] };
  const updated = updateGridSolution(source, 'crossing-one', replacement);
  const imports = text => parse(text, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .filter(node => node.type === 'ImportDeclaration').map(node => text.slice(node.start, node.end));
  assert.deepEqual(imports(updated), imports(source));
  assert(updated.endsWith(source.slice(source.indexOf('  "crossing-two"'))));
  assert.match(updated, /"crossing-one": \{ maneuvers: 1, actions:/);

  const override = updateGridSolution(source, 'echange-sur-un-y', replacement);
  assert.deepEqual(imports(override), imports(source));
  assert(override.startsWith(source.slice(0, source.lastIndexOf('};')).trimEnd()));
  assert.match(override, /\.\.\.extendedCampaignSolutions,\s+"echange-sur-un-y": \{ maneuvers: 1, actions:/);

  const archived = updateGridSolution('export const archived = { exchange: {} };', 'exchange',
    { ...replacement, replayManeuvers: 2 }, 'archived');
  assert.match(archived, /exchange: \{ maneuvers: 1, replayManeuvers: 2, actions:/);
});
