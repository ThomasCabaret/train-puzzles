import { examples } from './examples.js';
import { crossingPuzzle } from './crossings.js';
import { campaignLevels } from './campaign-levels.js';
import { tutorialPuzzle } from './tutorial.js';
import { previewLevels, promotedLevels } from './preview-levels.js';

const example = (id, placement) => ({ ...examples.find(item => item.id === id), placement });
function school(id) {
  const puzzle = example(id, { locomotive: 2, green: 1, magenta: 1 });
  const [locomotive, ...wagons] = puzzle.goal.goals;
  return { ...puzzle, goal: { type: 'all', goals: [{ ...locomotive, range: [2, 4], alone: true }, ...wagons] } };
}

export const gridCatalog = {
  tutorial: tutorialPuzzle,
  'crossing-one': crossingPuzzle(1, 6, 7),
  'crossing-two': crossingPuzzle(2, 10, 11),
  'crossing-three': crossingPuzzle(3, 14, 15),
  bridge: example('low-bridge', { locomotive: 3, blue: 2, red: 2 }),
  'school-y': school('school-y'),
  'school-triangle': school('school-triangle'),
  ...campaignLevels,
  ...previewLevels,
  ...promotedLevels
};

export function demonstrationEndsAllowed(grid, puzzle, state) {
  const allowed = (puzzle.allowedFinalEnds || []).reduce((mask, id) => mask | grid.junctionBits[id], 0);
  return state.groups.every(group => !(group.endpoints & ~allowed));
}

export function bridgeExactFinish(grid, initial) {
  const { L, X, Y } = grid.stockIndex;
  const locomotive = initial.groups.find(g => g.rank === L);
  const blue = initial.groups.find(g => g.rank === X), red = initial.groups.find(g => g.rank === Y);
  return grid.state([locomotive, grid.group(blue.members, red.cells), grid.group(red.members, blue.cells)]);
}
