import { writeFile } from 'node:fs/promises';
import { formationLevels } from '../model/formation-levels.js';
import { shortestGridRoute } from '../model/grid-search.js';
import { formationTargets } from '../model/train-formation.js';
import { GridSession } from '../presentation/grid-session.js';
import { hasShortTurnoutLoop } from './formation-audit.mjs';

const solutions = {};
for (const [id, puzzle] of Object.entries(formationLevels)) {
  const session = new GridSession(puzzle), { grid, initial } = session;
  if (hasShortTurnoutLoop(grid)) throw Error(`${id} : une rame peut revenir sur son aiguillage.`);
  const contract = puzzle.goal.goals[0];
  const targets = formationTargets(grid, contract);
  const minimum = shortestGridRoute(grid, initial, session.goal.matches, { targets });
  if (minimum.status !== 'solved') throw Error(`${id}: ${minimum.status}`);
  const atBuffer = formationTargets(grid, contract, { atBuffer: true });
  const replay = shortestGridRoute(grid, initial, session.goal.matches, { targets: atBuffer });
  if (replay.status !== 'solved' || replay.maneuvers !== minimum.maneuvers) {
    throw Error(`${id}: la mise en butée ne correspond pas au minimum.`);
  }
  const used = new Set(replay.steps.flatMap(turn => (turn.walk || []).map(code => grid.cells[Math.abs(code)].segment)));
  const unused = puzzle.definition.segments.filter(segment => !used.has(segment.id));
  if (unused.length) throw Error(`${id} : voies inutilisées dans le rejeu (${unused.map(segment => segment.id).join(', ')}).`);
  const actions = replay.steps.map(turn => {
    if (turn.type) {
      const action = session.actionFor(turn);
      session.toggle(action);
      return action;
    }
    session.commit(session.choice([turn], 'L'));
    return { type: 'move', vehicle: 'L', cells: turn.moved.cells, direction: turn.direction };
  });
  if (!session.solved || session.count !== minimum.maneuvers) throw Error(`${id}: rejeu invalide.`);
  solutions[id] = { maneuvers: minimum.maneuvers, actions };
  console.log(`${id} : ${minimum.maneuvers} manœuvres, ${minimum.expanded} positions dans les deux frontières`);
}

const entries = Object.entries(solutions).map(([id, { maneuvers, actions }]) =>
  `  '${id}': { maneuvers: ${maneuvers}, actions: [\n${actions.map(action => '    ' + JSON.stringify(action)).join(',\n')}\n  ] }`);
await writeFile(new URL('../model/formation-solutions.js', import.meta.url),
  `export const formationSolutions = {\n${entries.join(',\n')}\n};\n`);
