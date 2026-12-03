import { examples } from './examples.js';
import { crossingPuzzle } from './crossings.js';
import { campaignLevels } from './campaign-levels.js';

const example = (id, placement, engineHome) => ({ ...examples.find(item => item.id === id), placement, engineHome });
const engineHome = { segment: 'base', start: 2, end: 4 };

export const gridCatalog = {
  'crossing-one': crossingPuzzle(1, 4, 5),
  'crossing-two': crossingPuzzle(2, 8, 9),
  'crossing-three': crossingPuzzle(3, 12, 16),
  bridge: example('low-bridge', { locomotive: 3, blue: 2, red: 2 }),
  'school-y': example('school-y', { locomotive: 2, green: 1, magenta: 1 }, engineHome),
  'school-triangle': example('school-triangle', { locomotive: 2, green: 1, magenta: 1 }, engineHome),
  ...campaignLevels
};

export function demonstrationEndsAllowed(grid, puzzle, state) {
  const allowed = (puzzle.allowedFinalEnds || []).reduce((mask, id) => mask | grid.junctionBits[id], 0);
  return state.groups.every(group => !(group.endpoints & ~allowed));
}

/** Goal predicate for the single-engine puzzles, evaluated on the integer
 * cells of each vehicle. The solver can call it on detached layouts. */
export function exchangeGoal(grid, puzzle, state) {
  for (const goal of puzzle.goal.goals) {
    const index = grid.stockIndex[goal.vehicle];
    const g = state.groups.find(g => g.members.some(m => Math.abs(m) === index));
    const member = g.members.findIndex(m => Math.abs(m) === index);
    const offset = g.members.slice(0, member).reduce((n, m) => n + grid.stock[Math.abs(m)].length, 0);
    const body = g.cells.slice(offset, offset + grid.stock[index].length).map(c => grid.cells[Math.abs(c)]);
    if (body.some(c => c.segment !== goal.segment)) return false;
    if (goal.vehicle === 'L' && puzzle.engineHome) {
      const { start, end } = puzzle.engineHome;
      if (g.members.length !== 1 || body.some(c => c.offset < start || c.offset >= end)) return false;
    }
  }
  return true;
}
