// Offline reachability tool. It searches legal game actions; it never mutates
// the board directly. The resulting fixtures are replayed by the test suite.
import { writeFile, mkdir } from 'node:fs/promises';
import { puzzles, puzzleDrafts } from '../src/puzzles.js';
import { initialState, applyAction, availableCouplings, isSolved, goalStatus, vehiclePositions, assertState } from '../src/engine.js';

const p = [...puzzles, ...puzzleDrafts].find(p => p.id === (process.argv[2] || 'pont'));
if (!p) throw Error('Identifiant de puzzle inconnu.');
const graph = p.graph;
const engines = Object.keys(p.stock).filter(id => p.stock[id].kind === 'engine');
const nodes = p.network.nodes.filter(n => n.switch);
const distance = {};
for (const origin of Object.keys(graph.cells)) {
  const distances = { [origin]: 0 }, queue = [origin];
  for (let i = 0; i < queue.length; i++) for (const neighbor of graph.cells[queue[i]].neighbors) if (distances[neighbor] == null) { distances[neighbor] = distances[queue[i]] + 1; queue.push(neighbor); }
  distance[origin] = distances;
}
function key(s) {
  return s.groups.map(g => {
    const a = `${g.parts.map(p => p.id).join(',')}:${g.cells.join(',')}`;
    const b = `${g.parts.toReversed().map(p => p.id).join(',')}:${g.cells.toReversed().join(',')}`;
    return a < b ? a : b;
  }).sort().join('|') + '/' + nodes.map(n => s.switches[n.id]).join(',');
}
function heuristic(s) {
  const positions = vehiclePositions(p, s);
  let cost = 0;
  for (const goal of p.goals) {
    if (goal.type === 'position') {
      const actual = positions[goal.vehicle].cells;
      cost += Math.min(distance[actual[0]][goal.cells[0]], distance[actual.at(-1)][goal.cells[0]]);
    } else {
      const target = Object.keys(graph.cells).filter(id => graph.cells[id].edge === goal.edge);
      for (const id of goal.order) cost += Math.min(...target.map(cell => distance[positions[id].cells[0]][cell]));
      cost += new Set(goal.order.map(id => positions[id].groupIndex)).size * 8 - 8;
    }
  }
  return cost;
}
function compact(s) { s.moves = 0; s.steps = 0; s.operations = 0; s.lastMove = null; return s; }
const heap = [];
function push(item) { heap.push(item); let i = heap.length - 1; while (i) { const parent = (i - 1) >> 1; if (heap[parent].score <= item.score) break; heap[i] = heap[parent]; i = parent; } heap[i] = item; }
function pop() { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; while (true) { let next = i * 2 + 1; if (next >= heap.length) break; if (next + 1 < heap.length && heap[next + 1].score < heap[next].score) next++; if (heap[next].score >= last.score) break; heap[i] = heap[next]; i = next; } heap[i] = last; } return top; }
const start = initialState(p), seen = new Map([[key(start), 0]]);
push({ state: start, parent: null, action: null, depth: 0, score: heuristic(start) });
let explored = 0, winner, bestH = Infinity;
const limit = Number(process.env.SEARCH_LIMIT || 40000);
const weight = Number(process.env.SEARCH_WEIGHT || 1.8);
while (heap.length && explored < limit) {
  const current = pop(), s = current.state;
  if (isSolved(p, s)) { winner = current; break; }
  explored++;
  const h = heuristic(s);
  if (h < bestH) { bestH = h; console.log(`${p.id}: ${explored} états, distance restante ${h}, profondeur ${current.depth}`); }
  const offer = (next, action) => {
    const k = key(next), depth = current.depth + 1;
    if ((seen.get(k) ?? Infinity) <= depth) return;
    seen.set(k, depth);
    push({ state: compact(next), parent: current, action, depth, score: depth + heuristic(next) * weight });
  };
  for (const node of nodes) { const a = { type: 'switch', node: node.id }, r = applyAction(p, s, a); if (r.ok) offer(r.state, a); }
  const handled = new Set();
  for (const engine of engines) {
    const groupIndex = s.groups.findIndex(g => g.parts.some(part => part.id === engine));
    if (handled.has(groupIndex)) continue;
    handled.add(groupIndex);
    for (const coupling of availableCouplings(p, s, engine)) { const a = { type: 'couple', engine, end: coupling.end }, r = applyAction(p, s, a); if (r.ok) offer(r.state, a); }
    for (let at = 1; at < s.groups[groupIndex].parts.length; at++) { const a = { type: 'uncouple', engine, at }, r = applyAction(p, s, a); if (r.ok) offer(r.state, a); }
    for (const direction of [-1, 1]) {
      let moved = s, lastOffered = 0;
      for (let steps = 1; steps < 150; steps++) {
        const r = applyAction(p, moved, { type: 'move', engine, direction });
        if (!r.ok) { if (steps > 1 && lastOffered !== steps - 1) offer(structuredClone(moved), { type: 'move', engine, direction, steps: steps - 1 }); break; }
        moved = r.state;
        const group = moved.groups.find(g => g.parts.some(part => part.id === engine));
        let boundary = 0;
        const nearSwitch = group.parts.some(part => {
          const first = graph.cells[group.cells[boundary]], last = graph.cells[group.cells[boundary + p.stock[part.id].length - 1]];
          boundary += p.stock[part.id].length;
          return [first, last].some(cell => cell.node || cell.neighbors.some(id => graph.cells[id].node));
        });
        const goal = goalStatus(p, moved).some((g, i) => g.done && !goalStatus(p, s)[i].done);
        if (nearSwitch || goal || availableCouplings(p, moved, engine).length) { offer(structuredClone(moved), { type: 'move', engine, direction, steps }); lastOffered = steps; }
      }
    }
  }
}
if (!winner) { console.log(`Pas de solution trouvée après ${explored} états (${seen.size} découverts).`); process.exitCode = 1; }
else {
  const actions = [];
  for (let cursor = winner; cursor.parent; cursor = cursor.parent) actions.unshift(cursor.action);
  let replay = initialState(p);
  for (const action of actions) {
    for (let i = 0; i < (action.steps || 1); i++) { const r = applyAction(p, replay, action); if (!r.ok) throw Error(r.reason); replay = r.state; assertState(p, replay); }
    replay = applyAction(p, replay, { type: 'stop' }).state;
  }
  if (!isSolved(p, replay)) throw Error('Replay non résolu');
  console.log(`Solution vérifiée : ${actions.length} actions, ${replay.moves} manœuvres, ${explored} états.`);
  await mkdir('tests/solutions', { recursive: true });
  await writeFile(`tests/solutions/${p.id}.json`, JSON.stringify({ puzzle: p.id, revision: p.revision, actions }, null, 2) + '\n');
}
