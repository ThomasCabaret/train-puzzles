import { gridCatalog } from '../model/grid-catalog.js';
import { segmentWalk } from '../model/grid.js';
import { GridSession } from '../presentation/grid-session.js';
import { drawingFor, portraitDrawing, stockDrawing, stockOnPath } from '../presentation/scene.js';
import { bodyCollisions } from '../presentation/safety.js';

const samples = 32;
const abs = Math.abs;
const description = vehicle => `${vehicle.kind}/${vehicle.length}`;

function paths(grid, members, cells = [], length = members.reduce((sum, id) => sum + grid.stock[id].length, 0)) {
  if (!length) return grid.group(members, cells) ? [cells] : [];
  const candidates = cells.length ? grid.exits.get(cells.at(-1)).map(exit => exit.cell) : [...grid.exits.keys()];
  return candidates.flatMap(cell => paths(grid, members, [...cells, cell], length - 1));
}

function bodies(grid, members, cells, drawing, time = 0) {
  const runs = segmentWalk(grid, cells);
  const { segment, start, direction } = runs[0];
  const first = direction === 1 ? start : grid.lines[segment].length - 1 - start;
  const types = members.map(id => ({ vehicle: grid.stock[id].id, forward: true }));
  return stockOnPath(grid.model, types, runs, first + time, 'test', drawing);
}

function conflict(grid, a, b) {
  return (a.reservations & b.reservations) || (a.crossings & b.endpoints) || (a.endpoints & b.crossings) ||
    a.cells.some(cell => b.cells.some(other => abs(other) === abs(cell)));
}

function audit(grid, drawing, moving, other) {
  // Between two samples a body can travel at most half the sampled arc
  // interval. Use twice that allowance when both bodies are moving.
  const threshold = stockDrawing.outlineWidth + .02;
  const allowance = drawing.unit / (2 * samples);
  const still = paths(grid, [other]).map(cells => ({ cells, group: grid.group([other], cells), body: bodies(grid, [other], cells, drawing)[0] }));
  let worst;
  function record(overlap, route, stationary) {
    if (!worst || overlap > worst.overlap) worst = { overlap: Number(overlap.toFixed(3)), route, stationary };
  }
  for (const cells of paths(grid, [moving])) {
    const source = grid.group([moving], cells);
    for (const exit of grid.exits.get(cells.at(-1))) {
      const walk = [...cells, exit.cell];
      const dest = grid.group([moving], walk.slice(1));
      if (!dest) continue;
      const neighbors = still.filter(item => !conflict(grid, source, item.group) && !conflict(grid, dest, item.group) &&
        !((item.group.reservations | item.group.endpoints) & exit.reservation));
      for (let i = 0; i <= samples; i++) {
        const [body] = bodies(grid, [moving], walk, drawing, i / samples);
        for (const neighbor of neighbors) for (const { overlap } of bodyCollisions([body, neighbor.body], threshold + allowance)) {
          record(overlap, walk, neighbor.cells);
        }
      }
    }
  }
  for (const cells of paths(grid, [moving, other])) {
    for (const exit of grid.exits.get(cells.at(-1))) {
      const walk = [...cells, exit.cell];
      if (!grid.group([moving, other], walk.slice(1))) continue;
      for (let i = 0; i <= samples; i++) for (const { overlap } of bodyCollisions(bodies(grid, [moving, other], walk, drawing, i / samples), threshold + 2 * allowance)) {
        record(overlap, walk, null);
      }
    }
  }
  return worst;
}

const requested = process.argv.slice(2);
let failures = 0;
for (const [mode, puzzle] of Object.entries(gridCatalog)) {
  if (requested.length && !requested.includes(mode)) continue;
  const { grid } = new GridSession(puzzle);
  const pairs = new Map();
  for (const a of grid.stock.slice(1)) for (const b of grid.stock.slice(1)) {
    if (a.id !== b.id) pairs.set(`${description(a)} / ${description(b)}`, [grid.stockIndex[a.id], grid.stockIndex[b.id]]);
  }
  for (const [view, drawing] of [['desktop', drawingFor(puzzle)], ['portrait', portraitDrawing(puzzle)]]) {
    for (const [types, [a, b]] of pairs) {
      const worst = audit(grid, drawing, a, b);
      if (worst) { failures++; console.log(JSON.stringify({ mode, view, types, ...worst })); }
    }
  }
  console.log(`${mode} : vérifié`);
}
if (failures) process.exitCode = 1;
