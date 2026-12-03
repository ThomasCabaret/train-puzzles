import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compileNetwork, buffer, link, turnout } from '../model/network.js';
import { compileState } from '../model/state.js';
import { member, group, examples } from '../model/examples.js';
import { solveZone, mapZone } from '../model/zone.js';
import { moves, split, couple, successors, applyLogicalAction } from '../model/transitions.js';
import { RailwayProblem } from '../model/problem.js';

const end = (junction, port = 'end') => ({ junction, port });
const edge = (id, from, to, length, admits) => ({ id, from, to, length, ...(admits ? { admits } : {}) });
const vehicle = (id, kind = 'wagon', length = 1) => ({ id, kind, length });
const initial = (id, groups, other = {}) => ({ version: 1, puzzle: id, groups, ...other });
const unary = (variable, coefficient, bound, strict = false) => ({ terms: [{ variable, coefficient }], bound, strict });
const fixed = (name, value) => [unary(name, 1, value), unary(name, -1, -value)];

test('Translation symbolique : les autres groupes ne se déplacent pas pour faire de la place', () => {
  const model = compileNetwork({ version: 1, id: 'line', junctions: [buffer('W'), buffer('E')], segments: [edge('line', end('W'), end('E'), 10)], stock: [vehicle('L', 'engine', 2), vehicle('W')] });
  const s = compileState(model, initial('line', [group('l', [member('L')], 'line'), group('w', [member('W')], 'line')], { tracks: { line: { order: [{ group: 'l', step: 0 }, { group: 'w', step: 0 }], separation: ['gap'] } }, guards: fixed('w', 6) }));
  const before = JSON.stringify(s.state), results = [...moves(s, 'l')];
  assert(results.length);
  for (const result of results) {
    assert.equal(result.state.zone.bounds('w').lower, 6);
    assert.equal(result.state.zone.bounds('w').upper, 6);
    assert(result.state.zone.bounds('l').upper <= 4);
  }
  assert.equal(JSON.stringify(s.state), before);
  assert.equal([...moves(s, 'w')].length, 0);
});

test('L’image affine d’un dételage conserve la position relative, puis seul le moteur agit', () => {
  const before = solveZone(['q'], [unary('q', -1, 0), unary('q', 1, 3)]);
  const after = mapZone(before, [{ name: 'a', from: 'q', offset: 0 }, { name: 'b', from: 'q', offset: 2 }]);
  assert(after.accepts({ a: 1, b: 3 })); assert(!after.accepts({ a: 1, b: 4 }));
  const advanced = after.advance('a', 1);
  assert(advanced.accepts({ a: 2, b: 3 })); assert(!advanced.accepts({ a: 2, b: 1 }));
});

test('La projection conserve les conséquences des variables retirées', () => {
  const z = solveZone(['a', 'b'], [unary('a', -1, -1), { terms: [{ variable: 'a', coefficient: 1 }, { variable: 'b', coefficient: 1 }], bound: 3 }]);
  assert.equal(z.project(['b']).bounds('b').upper, 2);
});

test('La projection et l’image affine d’une zone vide restent vides', () => {
  const empty = solveZone(['a'], [unary('a', 1, 0), unary('a', -1, -1)]);
  assert(!empty.feasible); assert(!empty.project([]).feasible);
  assert(!mapZone(empty, []).feasible); assert(!empty.advance('a', 1).feasible);
  assert.throws(() => empty.project(['missing']), /inconnue/);
});

test('Les demi-unités restent exactes à travers fermeture forte, projection et image affine', () => {
  const zone = solveZone(['a', 'b'], [
    { terms: [{ variable: 'a', coefficient: 1 }, { variable: 'a', coefficient: 1 }], bound: .5 },
    unary('a', -1, 0), unary('b', 1, 0), unary('b', -1, 1)
  ]);
  const copy = solveZone(zone.variables, zone.constraints());
  assert.equal(copy.canonical(), zone.canonical());
  assert.equal(copy.project(['a']).bounds('a').upper, .25);
  assert.equal(mapZone(copy, [{ name: 'c', from: 'a', sign: -1, offset: 2 }]).bounds('c').lower, 1.75);
  assert(copy.advance('a', 1).accepts({ a: 2, b: -.5 }));
});

test('Les images affines rejettent une variable absente au lieu de perdre une contrainte', () => {
  const z = solveZone(['a'], [unary('a', 1, 2)]);
  assert.throws(() => mapZone(z, [{ name: 'b', from: 'missing' }]), /invalide/);
  assert.throws(() => mapZone(z, [{ name: 'b', from: 'a', sign: 0 }]), /invalide/);
});

test('Fermeture, projection et translation sont confrontées à des problèmes existentiels sur 40 zones', () => {
  let seed = 41;
  const random = n => { seed = (1664525 * seed + 1013904223) >>> 0; return seed % n; };
  for (let trial = 0; trial < 40; trial++) {
    const constraints = ['a', 'b', 'c'].flatMap(name => [unary(name, 1, 3), unary(name, -1, 3)]);
    for (let j = 0; j < 5; j++) constraints.push({ terms: [{ variable: ['a', 'b', 'c'][random(3)], coefficient: random(2) ? 1 : -1 }, { variable: ['a', 'b', 'c'][random(3)], coefficient: random(2) ? 1 : -1 }], bound: random(9) / 2, strict: Boolean(random(2)) });
    const zone = solveZone(['a', 'b', 'c'], constraints);
    if (!zone.feasible) continue;
    assert.equal(solveZone(zone.variables, zone.constraints()).canonical(), zone.canonical());
    const advanced = zone.advance('a', 1), projected = zone.project(['b', 'c']);
    for (let k = 0; k < 10; k++) {
      const a = random(13) / 2 - 3, b = random(13) / 2 - 3, c = random(13) / 2 - 3;
      const slice = [...constraints, ...fixed('b', b), ...fixed('c', c)];
      assert.equal(projected.accepts({ b, c }), solveZone(zone.variables, slice).feasible);
      assert.equal(advanced.accepts({ a, b, c }), solveZone(zone.variables, [...slice, unary('a', 1, a)]).feasible);
    }
  }
});

for (const da of [1, -1]) for (const db of [1, -1]) test(`Atteler puis dételer préserve les positions et l’orientation (${da}, ${db})`, () => {
  const model = compileNetwork({ version: 1, id: 'line', junctions: [buffer('W'), buffer('E')], segments: [edge('line', end('W'), end('E'), 10)], stock: [vehicle('L', 'engine'), vehicle('W')] });
  const s = compileState(model, initial('line', [group('l', [member('L', da === 1)], 'line', da), group('w', [member('W', db === 1)], 'line', db)], { tracks: { line: { order: [{ group: 'l', step: 0 }, { group: 'w', step: 0 }], separation: ['touch'] } }, guards: [...fixed('l', da === 1 ? 0 : 9), ...fixed('w', db === 1 ? 1 : 8)] }));
  const joined = couple(s, 'l', da === 1 ? 'end' : 'start', 'w', db === 1 ? 'start' : 'end');
  assert(joined); assert.equal(joined.state.groups.size, 1);
  for (const id of ['L', 'W']) assert.equal(joined.state.vehicles.get(id).directions.line, 1);
  const unjoined = split(joined.state, [...joined.state.groups.keys()][0], 1);
  assert(unjoined); assert.equal(unjoined.state.key, s.key);
});

test('Dételer un attelage sur la jonction libère les points sans déplacer les véhicules', () => {
  const model = compileNetwork({ version: 1, id: 'joined', junctions: [buffer('W'), link('J', 'a', 'b'), buffer('E')], segments: [edge('a', end('W'), end('J', 'a'), 3), edge('b', end('J', 'b'), end('E'), 3)], stock: [vehicle('L', 'engine'), vehicle('W')] });
  const s = compileState(model, initial('joined', [{ id: 'g', members: [member('L'), member('W')], path: [{ segment: 'a', direction: 1 }, { segment: 'b', direction: 1 }], cuts: [{ kind: 'coupling', after: 'L' }] }]));
  const result = split(s, 'g', 1);
  assert(result); assert.deepEqual(result.state.locks, {});
  assert.equal(result.state.zone.bounds('g:L').lower, 2);
  assert.equal(result.state.zone.bounds('g:W').upper, 0);
  const back = couple(result.state, 'g:L', 'end', 'g:W', 'start');
  assert(back); assert.equal(back.state.key, s.key);
});

test('Un attelage absent à l’avant ne peut être créé par une transition', () => {
  const e = structuredClone(examples[1]); e.definition.stock[0].front = { coupler: false };
  const s = compileState(compileNetwork(e.definition), e.initial);
  for (const r of successors(s)) if (r.action.type === 'couple') assert(!r.state.couplings.some(pair => pair.some(x => x.vehicle === 'L' && x.end === 'front')));
});

test('Interdiction de pont : pas de saut au-dessus du tronçon interdit même si l’arrivée est libre', () => {
  const model = compileNetwork({ version: 1, id: 'bridge', junctions: [buffer('W'), link('U', 'a', 'bridge'), link('V', 'bridge', 'b'), buffer('E')], segments: [edge('a', end('W'), end('U', 'a'), 4), edge('bridge', end('U', 'bridge'), end('V', 'bridge'), 1, { kinds: ['engine'] }), edge('b', end('V', 'b'), end('E'), 4)], stock: [vehicle('L', 'engine'), vehicle('W')] });
  const s = compileState(model, initial('bridge', [group('g', [member('W'), member('L')], 'a')]));
  const results = [...moves(s, 'g')]; assert(results.length);
  assert(results.every(r => !r.state.vehicles.get('W').segments.includes('bridge') && !r.state.vehicles.get('W').segments.includes('b')));
});

test('Le moteur ne dégage pas un aiguillage en cachant une locomotive dans un tiroir trop court', () => {
  const definition = { version: 1, id: 'short-stem', junctions: [buffer('W'), buffer('E'), buffer('S'), turnout('J', 'stem', ['left', 'right'])], segments: [edge('left', end('W'), end('J', 'left'), 4), edge('stem', end('J', 'stem'), end('E'), 1), edge('right', end('J', 'right'), end('S'), 4)], stock: [vehicle('L', 'engine', 2)] };
  const p = new RailwayProblem(definition, initial('short-stem', [group('g', [member('L')], 'left')]), { type: 'onSegment', vehicle: 'L', segment: 'right' });
  const r = p.solve({ maxStates: 200, maxMs: 2000 });
  assert.equal(r.status, 'exhausted');
});

test('Une traversée balayée respecte le cœur de croisement occupé même si l’arrivée le dégage', () => {
  const definition = { version: 1, id: 'diamond', junctions: [buffer('W'), buffer('E'), buffer('N'), buffer('S'), { id: 'J', kind: 'crossing', ports: ['W', 'E', 'N', 'S'], modes: [{ id: 'through', routes: [{ ports: ['W', 'E'], resource: 'crossing' }, { ports: ['N', 'S'], resource: 'crossing' }] }] }], segments: [edge('west', end('W'), end('J', 'W'), 3), edge('east', end('J', 'E'), end('E'), 3), edge('north', end('N'), end('J', 'N'), 3), edge('south', end('J', 'S'), end('S'), 3)], stock: [vehicle('L', 'engine'), vehicle('M', 'engine', 2)] };
  const start = initial('diamond', [group('a', [member('L')], 'west'), { id: 'b', members: [member('M')], path: [{ segment: 'north', direction: 1 }, { segment: 'south', direction: 1 }], cuts: [{ kind: 'body', vehicle: 'M' }] }]);
  const blocked = [...moves(compileState(compileNetwork(definition), start), 'a')];
  assert(blocked.every(r => !r.state.vehicles.get('L').segments.includes('east')));
  definition.junctions.at(-1).modes[0].routes[1].resource = 'another-level';
  const allowed = [...moves(compileState(compileNetwork(definition), start), 'a')];
  assert(allowed.some(r => r.state.vehicles.get('L').segments.every(s => s === 'east')));
});

test('Reculer conserve le sens intrinsèque ; parcourir la boucle peut réellement retourner la locomotive', () => {
  const e = structuredClone(examples[1]);
  // Synthetic balloon loop: unlike Transum's bridge, the main is its stem.
  e.definition.junctions[0] = turnout('J', 'main', ['left', 'right']);
  e.definition.stock = e.definition.stock.filter(v => v.id === 'L');
  e.initial.groups = e.initial.groups.filter(g => g.id === 'locomotive');
  const s = compileState(compileNetwork(e.definition), e.initial);
  assert.equal(s.vehicles.get('L').directions.main, -1);
  const results = [...moves(s, 'locomotive', -1)];
  const sameSegment = results.filter(r => r.action.walk.length === 1);
  assert(sameSegment.every(r => r.state.vehicles.get('L').directions.main === -1));
  const loop = results.find(r => r.action.walk.some(step => step.segment === 'bridge') && r.state.vehicles.get('L').segments.every(segment => segment === 'main'));
  assert(loop); assert.equal(loop.state.vehicles.get('L').directions.main, 1);
  assert.equal(applyLogicalAction(s, loop.action).key, loop.state.key);
});

test('Une borne de recherche est rapportée comme une borne, jamais comme une impossibilité', () => {
  const e = examples[1], p = new RailwayProblem(e.definition, e.initial, e.goal);
  const result = p.solve({ maxStates: 0 }); assert.equal(result.status, 'limit'); assert.equal(result.reason, 'maxStates');
});

test('Recherche et rejeu complet du pont bas à partir de la seule structure logique', () => {
  const e = examples[1], p = new RailwayProblem(e.definition, e.initial, e.goal);
  const result = p.solve({ maxMs: 20000 });
  assert.equal(result.status, 'solved'); assert(result.expanded > 0);
  const played = p.replay(result.actions);
  assert(played.solved); assert.equal(played.state.key, result.final.key);
  assert(result.actions.some(a => a.type === 'move'));
  assert(result.actions.some(a => a.type === 'couple'));
  assert(result.actions.some(a => a.type === 'split'));
  assert(!/"(?:cells|pixels|coordinates)":/.test(JSON.stringify(result.actions)));
  assert.throws(() => applyLogicalAction(p.initialState(), { type: 'move', group: 'blue', direction: 1, walk: [] }), /illégale/);
});

test('Recherche fraîche du triangle avec une locomotive trop longue pour le tiroir ouest', { timeout: 60000 }, () => {
  const e = examples[2], p = new RailwayProblem(e.definition, e.initial, e.goal);
  const result = p.solve({ maxStates: 20000, maxMs: 55000 });
  assert.equal(result.status, 'solved', JSON.stringify(result));
  assert(result.expanded > 0);
  const checked = p.replay(result.actions);
  assert(checked.solved); assert.equal(checked.state.key, result.final.key);
  for (const state of checked.states) {
    const position = state.vehicles.get('L');
    assert(!position.segments.every(segment => segment === 'west'));
  }
});

for (const id of ['low-bridge', 'school-triangle']) test(`Rejeu du scénario logique enregistré : ${id}`, async () => {
  const fixture = JSON.parse(await readFile(new URL(`./logical-solutions/${id}.json`, import.meta.url), 'utf8'));
  const e = examples.find(e => e.id === id), p = new RailwayProblem(e.definition, e.initial, e.goal);
  assert.equal(fixture.version, 1); assert.equal(fixture.puzzle, id);
  const checked = p.replay(fixture.actions);
  assert(checked.solved); assert.equal(checked.states.length, fixture.actions.length + 1);
});
