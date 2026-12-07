import { examples, group, member } from './examples.js';

const original = examples.find(puzzle => puzzle.id === 'passing-trains');

export function crossingPuzzle(wagons, west, east, approach = 1, garage = 2) {
  const definition = structuredClone(original.definition);
  const id = `passing-trains-${wagons}`;
  definition.id = id;
  for (const [segment, length] of [['west', west], ['east', east], ['lead', approach], ['siding', garage]]) {
    definition.segments.find(s => s.id === segment).length = length;
  }
  const wagonsA = Array.from({ length: wagons }, (_, i) => `A${i + 1}`);
  const wagonsB = wagonsA.map(name => name.replace('A', 'B'));
  definition.stock = [
    { id: 'LA', kind: 'engine', length: 1 }, ...wagonsA.map(id => ({ id, kind: 'wagon', length: 2 })),
    { id: 'LB', kind: 'engine', length: 1 }, ...wagonsB.map(id => ({ id, kind: 'wagon', length: 2 }))
  ];
  const trainA = wagonsA.toReversed().concat('LA').map(id => member(id));
  const trainB = ['LB', ...wagonsB].map(id => member(id, false));
  return {
    id, definition, wagons, source: original.source, clarification: original.clarification,
    title: ['Le croisement · 1 wagon', 'Le croisement · 2 wagons', 'Le croisement · 3 wagons'][wagons - 1],
    initial: { version: 1, puzzle: id, groups: [group('trainA', trainA, 'west'), group('trainB', trainB, 'east')] },
    placement: { trainA: 0, trainB: east - (1 + 2 * wagons) },
    goal: { type: 'all', goals: [
      { type: 'formation', segment: 'east', direction: 1, engine: 'LA', order: ['LA', ...wagonsA] },
      { type: 'formation', segment: 'west', direction: -1, engine: 'LB', order: ['LB', ...wagonsB] }
    ] }
  };
}

export function crossingFinish(grid, puzzle, { atBuffers = false } = {}) {
  const [a, b] = puzzle.initial.groups.map(g => g.members.map(m => (m.forward ? 1 : -1) * grid.stockIndex[m.vehicle]));
  const size = 1 + 2 * puzzle.wagons;
  const result = [];
  const leftLimit = atBuffers ? 0 : grid.lines.west.length - size;
  const rightLimit = grid.lines.east.length - size;
  for (let left = 0; left <= leftLimit; left++) {
    for (let right = atBuffers ? rightLimit : 0; right <= rightLimit; right++) {
      result.push(grid.state([grid.onTrack('west', 1, left, b), grid.onTrack('east', 1, right, a)]));
    }
  }
  return result;
}
