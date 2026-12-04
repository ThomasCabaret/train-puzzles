import { writeFile, readFile } from 'node:fs/promises';
import { bridgeExactFinish, demonstrationEndsAllowed, gridCatalog, exchangeGoal } from '../model/grid-catalog.js';
import { crossingFinish } from '../model/crossings.js';
import { tutorialFinish } from '../model/tutorial.js';
import { shortestGridRoute, reconstructGridRoute } from '../model/grid-search.js';
import { GridSession } from '../presentation/grid-session.js';

const args = process.argv.slice(2);
const [mode, packedFile] = args.filter(arg => !arg.startsWith('--'));
const clear = args.includes('--clear'), park = args.includes('--parking');
const puzzle = gridCatalog[mode];
if (!puzzle) throw Error('Indiquez un puzzle du catalogue.');
const session = new GridSession(puzzle), { grid } = session;
const targets = puzzle.wagons ? crossingFinish(grid, puzzle) :
  mode === 'tutorial' ? [tutorialFinish(grid)] :
  mode === 'bridge' ? [bridgeExactFinish(grid, session.initial)] : [];
const goal = state => targets.length ? targets.some(t => t.key === state.key) : exchangeGoal(grid, puzzle, state);
const clearTurnouts = state => demonstrationEndsAllowed(grid, puzzle, state);
const finish = clear ? state => goal(state) && clearTurnouts(state) : goal;
let result;
if (packedFile) {
  const [header, start, ...rows] = (await readFile(packedFile, 'utf8')).trim().split(/\r?\n/);
  const match = /^solved (\d+)$/.exec(header);
  if (!match || rows.length !== Number(match[1])) throw Error('Trace du solveur de croisement invalide.');
  const { west, east, lead, siding } = grid.lines;
  const cells = [...west, ...east, ...siding.toReversed().map(x => -x), ...lead.toReversed().map(x => -x)];
  const keyOf = row => {
    const anchors = row.trim().split(/\s+/).map(Number);
    if (anchors.length !== grid.stock.length - 1 || anchors.some(i => !Number.isInteger(i) || i < 0 || i >= cells.length)) throw Error('Cellule du solveur invalide.');
    const groups = anchors.map((index, i) => {
      const direction = i >= puzzle.wagons + 1 ? -1 : 1;
      const first = cells[index], next = index === west.length - 1 || index === cells.length - 1 ? east[0] : cells[index + 1];
      return grid.group([direction * (i + 1)], grid.stock[i + 1].length === 1 ? [first] : [first, next]);
    });
    if (groups.some(g => !g)) throw Error('Convoi du solveur invalide.');
    return grid.state(groups).key;
  };
  if (keyOf(start) !== grid.bare(session.initial).key) throw Error('Le départ de la trace ne correspond pas au puzzle.');
  result = { status: 'solved', maneuvers: Number(match[1]), steps: reconstructGridRoute(grid, session.initial, rows.map(keyOf), finish) };
} else {
  result = shortestGridRoute(grid, session.initial, finish, { targets: clear ? targets.filter(clearTurnouts) : targets });
}
if (result.status !== 'solved') throw Error(result.status);
const toAction = turn => turn.type ? session.actionFor(turn) : {
  type: 'move', vehicle: grid.stock[turn.actor.rank].id, cells: turn.moved.cells, direction: turn.direction
};
const actions = result.steps.map(toAction);
const final = result.steps.at(-1)?.state || session.initial;
const parking = [];
const bufferTarget = puzzle.wagons && park ? crossingFinish(grid, puzzle, { atBuffers: true })[0] : null;
if (park && (bufferTarget ? final.key !== bufferTarget.key : !clearTurnouts(final))) {
  const parkingTargets = bufferTarget ? [bufferTarget] : targets.filter(clearTurnouts);
  const parked = shortestGridRoute(grid, final, state => goal(state) && clearTurnouts(state), { targets: parkingTargets });
  if (parked.status !== 'solved' || parked.steps.some(step => !goal(step.state))) throw Error('Le dégagement doit conserver l’objectif atteint.');
  parking.push(...parked.steps.map(toAction));
}
const dataFile = new URL('../model/grid-solutions.js', import.meta.url);
// The module is served directly on GitHub Pages and kept human readable.
const current = (await import(dataFile)).gridSolutions;
const data = { ...current, [mode]: { maneuvers: result.maneuvers, actions, parking } };
const format = actions => actions.map(action => '    ' + JSON.stringify(action)).join(',\n');
await writeFile(dataFile, 'export const gridSolutions = {\n' + Object.entries(data).map(([id, value]) =>
  `  ${JSON.stringify(id)}: { maneuvers: ${value.maneuvers}, actions: [\n${format(value.actions)}\n  ]${value.parking?.length ? `, parking: [\n${format(value.parking)}\n  ]` : ''} }`).join(',\n') + '\n};\n');
console.log(`${mode} · ${result.maneuvers} manœuvres, ${actions.length} interactions${result.expanded ? `, ${result.expanded} états` : ''}`);
