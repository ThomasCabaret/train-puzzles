import test from 'node:test';
import assert from 'node:assert/strict';
import { puzzles, puzzleById, puzzleDrafts } from '../src/puzzles.js';
import { applyAction, initialState, assertState, makeNetwork, vehiclePositions, availableCouplings, goalStatus, isSolved, clone } from '../src/engine.js';

const cells = (edge, from, count) => Array.from({ length: count }, (_, i) => `${edge}:${from + i}`);
function lineFixture() {
  const puzzle = {
    id: 'test', network: { nodes: [{ id: 'A', x: 0, y: 0 }, { id: 'B', x: 200, y: 0 }], edges: [{ id: 'line', from: 'A', to: 'B', length: 20 }] },
    stock: { L: { kind: 'engine', length: 4 }, W: { kind: 'wagon', length: 4 } },
    initial: [{ parts: [{ id: 'L', reversed: false }], cells: cells('line', 3, 4) }, { parts: [{ id: 'W', reversed: false }], cells: cells('line', 7, 4) }],
    goals: [{ type: 'position', vehicle: 'W', cells: cells('line', 12, 4) }]
  };
  puzzle.graph = makeNetwork(puzzle.network);
  return puzzle;
}
function run(puzzle, state, action) { const result = applyAction(puzzle, state, action); assert.equal(result.ok, true, result.reason); assertState(puzzle, result.state); return result.state; }

for (const puzzle of puzzles) test(`${puzzle.id}: configuration valide, complète et non résolue`, () => {
  const state = initialState(puzzle);
  assertState(puzzle, state);
  assert.equal(isSolved(puzzle, state), false);
  assert.equal(Object.keys(vehiclePositions(puzzle, state)).length, Object.keys(puzzle.stock).length);
});

test('Un wagon détaché ne peut jamais se déplacer seul', () => {
  const p = lineFixture(), s = initialState(p), before = JSON.stringify(s);
  const r = applyAction(p, s, { type: 'move', engine: 'W', direction: 1 });
  assert.equal(r.ok, false); assert.equal(JSON.stringify(s), before);
});

test('Une collision est bloquée, puis l’attelage permet de pousser et de tirer', () => {
  const p = lineFixture(); let s = initialState(p);
  assert.equal(applyAction(p, s, { type: 'move', engine: 'L', direction: 1 }).ok, false);
  assert.equal(availableCouplings(p, s, 'L').length, 1);
  s = run(p, s, { type: 'couple', engine: 'L', end: 1 });
  const before = clone(s);
  s = run(p, s, { type: 'move', engine: 'L', direction: 1 });
  assert.deepEqual(vehiclePositions(p, s).W.cells, cells('line', 8, 4));
  s = run(p, s, { type: 'move', engine: 'L', direction: -1 });
  assert.deepEqual(s.groups, before.groups);
});

for (const sourceEnd of [-1, 1]) for (const otherEnd of [-1, 1]) test(`Attelage : orientation des extrémités ${sourceEnd}/${otherEnd}`, () => {
  const p = lineFixture(); let s = initialState(p);
  if (sourceEnd === -1) { s.groups[0].cells.reverse(); s.groups[0].parts[0].reversed = true; }
  if (otherEnd === 1) { s.groups[1].cells.reverse(); s.groups[1].parts[0].reversed = true; }
  const original = vehiclePositions(p, s);
  s = run(p, s, { type: 'couple', engine: 'L', end: sourceEnd });
  s = run(p, s, { type: 'move', engine: 'L', direction: 1 });
  assert.deepEqual([...vehiclePositions(p, s).L.cells].sort(), original.L.cells.map(id => `line:${Number(id.split(':')[1]) + 1}`).sort());
});

test('Dételer préserve les positions ; le wagon abandonné reste immobile', () => {
  const p = lineFixture(); let s = initialState(p);
  s = run(p, s, { type: 'couple', engine: 'L' });
  const wagonBefore = vehiclePositions(p, s).W.cells;
  s = run(p, s, { type: 'uncouple', engine: 'L', at: 1 });
  s = run(p, s, { type: 'move', engine: 'L', direction: -1 });
  assert.deepEqual(vehiclePositions(p, s).W.cells, wagonBefore);
});

test('Le comptage regroupe les pas d’un même appui, puis distingue le suivant', () => {
  const p = lineFixture(); let s = initialState(p);
  for (let i = 0; i < 3; i++) s = run(p, s, { type: 'move', engine: 'L', direction: -1 });
  assert.equal(s.moves, 1); assert.equal(s.steps, 3);
  s = run(p, s, { type: 'stop' });
  s = run(p, s, { type: 'move', engine: 'L', direction: 1 });
  assert.equal(s.moves, 2);
});

test('Aiguillage occupé : changement refusé sans mutation', () => {
  const p = puzzleById('croisement'); let s = initialState(p);
  for (let i = 0; i < 12; i++) s = run(p, s, { type: 'move', engine: 'A', direction: 1 });
  assert(s.groups[0].cells.includes('@A'));
  const before = JSON.stringify(s), result = applyAction(p, s, { type: 'switch', node: 'A' });
  assert.equal(result.ok, false); assert.equal(JSON.stringify(s), before);
});

test('Une branche inactive ne permet pas de franchir l’aiguillage', () => {
  const p = puzzleById('croisement'); let s = initialState(p);
  s = run(p, s, { type: 'switch', node: 'A' });
  let blocked;
  for (let i = 0; i < 30; i++) { const r = applyAction(p, s, { type: 'move', engine: 'A', direction: 1 }); if (!r.ok) { blocked = r; break; } s = r.state; assertState(p, s); }
  assert(blocked); assert.match(blocked.reason, /aiguillage/); assert.equal(s.groups[0].cells.includes('@A'), false);
});

test('Le petit garage ne peut pas absorber une locomotive trop longue', () => {
  const p = clone(puzzleDrafts.find(p => p.id === 'triangle'));
  // Exercise the first source variant's short upper siding independently of
  // the playable second variant (short left headshunt).
  p.network.edges.find(edge => edge.id === 'garage').length = 3;
  p.graph = makeNetwork(p.network);
  const s = initialState(p);
  // Place the engine just before the upper turnout on a cleared left arm.
  s.groups[0].cells = cells('gauche', 8, 8);
  s.groups[1].cells = cells('base', 1, 4);
  s.switches.A = 'gauche'; s.switches.C = 'gauche';
  assertState(p, s);
  let current = s, blocked;
  for (let i = 0; i < 15; i++) { const r = applyAction(p, current, { type: 'move', engine: 'L', direction: 1 }); if (!r.ok) { blocked = r; break; } current = r.state; assertState(p, current); }
  assert.match(blocked.reason, /bout de la voie/);
  assert(current.groups[0].cells.includes('@C'));
  assert.equal(applyAction(p, current, { type: 'switch', node: 'C' }).ok, false);
});

test('Pont bas : la locomotive passe, un wagon poussé est bloqué', () => {
  const p = puzzleById('pont'); let s = initialState(p);
  s.groups[0].cells = cells('gauche', 16, 4); s.groups[0].parts[0].reversed = false;
  s.groups[1].cells = cells('ligne', 2, 4);
  assertState(p, s);
  s = run(p, s, { type: 'move', engine: 'L', direction: 1 });
  s = run(p, s, { type: 'move', engine: 'L', direction: 1 });
  assert(vehiclePositions(p, s).L.cells.some(id => id.startsWith('pont:')));
  s = initialState(p);
  s.groups = [
    { parts: [{ id: 'L', reversed: false }, { id: 'X', reversed: false }], cells: cells('gauche', 12, 8) },
    s.groups[2]
  ];
  assertState(p, s);
  s = run(p, s, { type: 'move', engine: 'L', direction: 1 });
  const before = JSON.stringify(s), result = applyAction(p, s, { type: 'move', engine: 'L', direction: 1 });
  assert.equal(result.ok, false); assert.match(result.reason, /pont/); assert.equal(JSON.stringify(s), before);
});

test('La résolution exige tous les objectifs, pas seulement le déplacement de la loco', () => {
  const p = puzzleDrafts.find(p => p.id === 'triangle'), s = initialState(p);
  assert.equal(goalStatus(p, s).filter(g => g.done).length, 1);
  const x = s.groups[1].cells; s.groups[1].cells = s.groups[2].cells; s.groups[2].cells = x;
  assertState(p, s); assert(isSolved(p, s));
});

test('Une sauvegarde corrompue ne peut injecter une collision ou une traversée impossible', () => {
  const p = lineFixture(), s = initialState(p);
  s.groups[1].cells = [...s.groups[0].cells];
  assert.throws(() => assertState(p, s), /Collision/);
  const other = initialState(p); other.groups[0].cells[0] = 'line:19';
  assert.throws(() => assertState(p, other), /discontinu/);
});

test('Exploration déterministe : 6 000 actions conservent longueurs, continuité et absence de collision', () => {
  let seed = 19371;
  const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
  for (const p of puzzles) {
    let s = initialState(p);
    const engines = Object.keys(p.stock).filter(id => p.stock[id].kind === 'engine');
    for (let i = 0; i < 3000; i++) {
      const engine = engines[random(engines.length)];
      const options = [
        { type: 'move', engine, direction: 1 }, { type: 'move', engine, direction: -1 },
        { type: 'couple', engine }, { type: 'uncouple', engine, at: 1 + random(5) },
        ...p.network.nodes.filter(n => n.switch).map(n => ({ type: 'switch', node: n.id }))
      ];
      const previous = JSON.stringify(s), r = applyAction(p, s, options[random(options.length)]);
      assert.equal(JSON.stringify(s), previous, 'Le réducteur doit rester pur');
      if (r.ok) s = r.state;
      assertState(p, s);
    }
  }
});
