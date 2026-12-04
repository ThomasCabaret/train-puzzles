import { gridCatalog } from '../model/grid-catalog.js';
import { gridSolutions } from '../model/grid-solutions.js';
import { GridSession } from '../presentation/grid-session.js';

for (const [id, puzzle] of Object.entries(gridCatalog)) {
  if (id === 'tutorial' || (puzzle.wagons && !process.argv.includes(id))) continue;
  const { grid, initial } = new GridSession(puzzle);
  const start = grid.bare(initial);
  const seen = new Set([start.key]);
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const state = queue[cursor];
    queue[cursor] = null;
    for (const { layout } of grid.maneuvers(state)) {
      if (seen.has(layout.key)) continue;
      seen.add(layout.key);
      queue.push(layout);
    }
  }
  console.log(`${id}: ${gridSolutions[id].maneuvers}, ${seen.size}`);
}
