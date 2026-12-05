import { mkdir, writeFile } from 'node:fs/promises';
import { formationOrder, formationPuzzle, initialFormation } from '../model/train-formation.js';
import { hasShortTurnoutLoop } from './formation-audit.mjs';

const root = new URL('../artifacts/formation-search/', import.meta.url);
const scanLimit = Number(process.argv[2] ?? 180);
const maxLayouts = Number(process.argv[3] ?? 28_000);
const extended = process.argv.includes('--extended');
const specialized = process.argv.includes('--specialized');
const four = process.argv.includes('--four');
const families = {
  triangle: [[1, 3], [1, 3], [1, 4], [1, 4], [1, 4]],
  raquette: [[1, 3], [1, 3], [1, 4], [1, 4], [1, 4]],
  impasses: [[1, 4], [1, 4], [1, 4]],
  'trois-impasses': [[1, 3], [1, 4], [1, 4], [1, 3], [1, 4]],
  evitement: [[1, 3], [1, 3], [3, 5], [1, 4]],
  triangulaire: [[1, 3], [1, 4], [1, 4], [1, 4]],
  'triangle-filtre': [[1, 3], [1, 3], [1, 4], [1, 4], [1, 4]],
  rebroussements: [[2, 4], [1, 4], [1, 4]]
};

function* choices(bounds, index = 0, prefix = []) {
  if (index === bounds.length) { yield prefix; return; }
  const [min, max] = bounds[index];
  for (let length = min; length <= max; length++) yield* choices(bounds, index + 1, [...prefix, length]);
}

function layouts(family) {
  const turn = family.startsWith('triangle') || family === 'raquette';
  const cases = [];
  for (const wagons of four ? [4] : extended ? [3, 4] : [2, 3]) for (const engine of [1, 2]) for (const inner of choices(families[family])) {
    if (turn && (inner[0] > inner[1] || inner[0] === inner[1] && inner[3] > inner[4])) continue;
    const trainLength = wagons + engine;
    const sizes = [...(turn ? [trainLength + 1] : [trainLength + 1, trainLength + 1]), ...inner];
    const units = sizes.reduce((a, b) => a + b, 0);
    if (units > (turn ? 18 : 20) || inner.reduce((a, b) => a + b, 0) < trainLength + 1) continue;
    cases.push({ family, sizes, units, engine, wagons });
  }
  // Sample each stock size and track-length budget across the whole range.
  const groups = Map.groupBy(cases, item => `${item.wagons}/${item.engine}/${item.units}`);
  const buckets = [...groups.values()].sort(([a], [b]) => b.wagons - a.wagons || a.units - b.units || a.engine - b.engine);
  const result = [];
  for (let row = 0; result.length < cases.length; row++) for (const bucket of buckets) {
    if (row >= bucket.length) continue;
    const middle = Math.floor(bucket.length / 2);
    const index = row % 2 ? middle - (row + 1) / 2 : middle + row / 2;
    result.push(bucket[index]);
  }
  return result;
}

function scan(spec) {
  const puzzle = formationPuzzle({ ...spec, id: 'formation-recherche' });
  const { grid, initial } = initialFormation(puzzle);
  if (hasShortTurnoutLoop(grid)) return { ...spec, rejected: 'short-turnout-loop', positions: 0, goals: [] };
  const contract = puzzle.goal.goals[0];
  const start = grid.bare(initial);
  // Wagon ends are mechanically interchangeable. Preserve the direction of
  // the locomotive and the identity and locations of every wagon.
  const keyOf = state => state.groups.map(body => body.rank === 1 ? body.cells.join(',') : Math.abs(body.cells[0])).join('/');
  const queue = [{ state: start, distance: 0 }], seen = new Set([keyOf(start)]);
  const goals = new Map(), target = JSON.stringify(contract.order);
  for (let i = 0; i < queue.length; i++) {
    if (queue.length > maxLayouts) return { ...spec, limited: true, positions: queue.length, goals: [] };
    const { state, distance } = queue[i];
    queue[i] = null;
    const slots = grid.lines[contract.segment];
    const accepted = state.groups.every(body => body.cells.every(code => grid.cells[Math.abs(code)].segment === contract.segment));
    if (accepted) {
      const order = formationOrder(grid, state, contract);
      if (order && (contract.direction === -1) === (JSON.stringify(order) === target)) {
        const key = order.join('/');
        if (!goals.has(key)) goals.set(key, { order: order.slice(1), moves: distance });
        const found = goals.get(key);
        if (found.clear == null && !state.groups.some(body => body.cells.includes(contract.direction === 1 ? slots[0] : slots.at(-1)) ||
          body.cells.includes(contract.direction === 1 ? -slots[0] : -slots.at(-1)))) found.clear = distance;
      }
    }
    for (const turn of grid.maneuvers(state)) {
      const key = keyOf(turn.layout);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ state: turn.layout, distance: distance + 1 });
    }
  }
  return { ...spec, positions: seen.size, goals: [...goals.values()] };
}

await mkdir(root, { recursive: true });
const rows = [];
const queued = (four ? ['impasses'] : specialized ? ['triangle-filtre', 'rebroussements'] : Object.keys(families)).map(layouts);
const report = new URL(four ? 'four.json' : specialized ? 'specialized.json' : extended ? 'extended.json' : 'campaign.json', root);
for (let i = 0; rows.length < scanLimit && queued.some(queue => i < queue.length); i++) {
  for (const queue of queued) if (queue[i] && rows.length < scanLimit) rows.push(scan(queue[i]));
  if (i % 5 === 0 || rows.length === scanLimit) {
    await writeFile(report, JSON.stringify(rows));
    console.log(`${rows.length}/${scanLimit} réseaux, ${rows.flatMap(row => row.goals).length} contrats résolus`);
  }
}
await writeFile(report, JSON.stringify(rows));
