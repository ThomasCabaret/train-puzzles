import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { puzzles } from '../src/puzzles.js';
import { initialState, applyAction, assertState, isSolved } from '../src/engine.js';

for (const puzzle of puzzles) test(`${puzzle.id}: une solution complète est rejouable avec les seules actions autorisées`, async () => {
  const fixture = JSON.parse(await readFile(new URL(`./solutions/${puzzle.id}.json`, import.meta.url), 'utf8'));
  assert.equal(fixture.revision, puzzle.revision);
  let state = initialState(puzzle);
  for (const action of fixture.actions) {
    for (let i = 0; i < (action.steps || 1); i++) {
      const result = applyAction(puzzle, state, action);
      assert.equal(result.ok, true, `${JSON.stringify(action)} : ${result.reason}`);
      state = result.state;
      assertState(puzzle, state);
    }
    state = applyAction(puzzle, state, { type: 'stop' }).state;
  }
  assert(isSolved(puzzle, state));
});
