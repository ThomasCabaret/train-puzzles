import test from 'node:test';
import assert from 'node:assert/strict';
import { compileNetwork, buffer, turnout, link, matchingRoutes } from '../model/network.js';
import { compileState } from '../model/state.js';
import { evaluateAbstractGoal } from '../model/abstract-goal.js';
import { examples, group, member } from '../model/examples.js';

const copy = value => structuredClone(value);
const end = (junction, port = 'end') => ({ junction, port });
const edge = (id, from, to, length, admits) => ({ id, from, to, length, ...(admits ? { admits } : {}) });
const initial = (id, groups, other = {}) => ({ version: 1, puzzle: id, groups, ...other });
const wagon = (id, length = 1) => ({ id, kind: 'wagon', length });
const loco = (id, length = 1) => ({ id, kind: 'engine', length });
function line(stock = [loco('L', 2)], length = 10) {
  return compileNetwork({ version: 1, id: 'line', junctions: [buffer('A'), buffer('B')], segments: [edge('line', end('A'), end('B'), length)], stock });
}
function joined(stock = [loco('L', 4)], lengths = [6, 6]) {
  return compileNetwork({ version: 1, id: 'joined', junctions: [buffer('A'), link('J', 'a', 'b'), buffer('B')], segments: [edge('a', end('A'), end('J', 'a'), lengths[0]), edge('b', end('J', 'b'), end('B'), lengths[1])], stock });
}

for (const example of examples) test(`Modèle sans géométrie : ${example.title}`, () => {
  const before = JSON.stringify(example), model = compileNetwork(example.definition), state = compileState(model, example.initial);
  assert(state.zone.feasible); assert(state.zone.accepts(state.witness()));
  assert.equal(evaluateAbstractGoal(state, example.goal), false);
  assert.equal(JSON.stringify(example), before, 'Compilation sans mutation');
  assert(!/"(?:x|y|cells|pixels|geometry)":/.test(state.key));
});

test('Un état rassemble tous les placements internes compatibles du même convoi', () => {
  const s = compileState(line(), initial('line', [group('g', [member('L')], 'line')]));
  for (const g of [0, .5, 3.14159, 8]) assert(s.zone.accepts({ g }));
  assert(!s.zone.accepts({ g: 8.001 }));
  assert.equal(s.poweredGroups[0], 'g');
});

test('Un wagon demeure non motorisé, même dans une zone admissible', () => {
  const model = line([wagon('W')]);
  const s = compileState(model, initial('line', [group('g', [member('W')], 'line')]));
  assert.equal(s.poweredGroups.length, 0);
});

test('Le sens d’un wagon et celui d’une locomotive distinguent les états', () => {
  for (const vehicle of [wagon('V'), loco('V')]) {
    const model = line([vehicle]);
    const a = initial('line', [group('g', [member('V')], 'line')]);
    const b = copy(a); b.groups[0].members[0].forward = false;
    assert.notEqual(compileState(model, a).key, compileState(model, b).key);
  }
});

test('Retourner la convention d’écriture d’un convoi conserve l’état physique', () => {
  const model = line([loco('L'), wagon('W')]);
  const a = initial('line', [group('first', [member('L'), member('W', false)], 'line')]);
  const b = initial('line', [group('renamed', [member('W'), member('L', false)], 'line', -1)]);
  assert.equal(compileState(model, a).key, compileState(model, b).key);
});

test('Un renversement de convention préserve aussi une contrainte de marge asymétrique', () => {
  const model = line();
  const a = initial('line', [group('a', [member('L')], 'line')], { guards: [{ terms: [{ variable: 'a', coefficient: 1 }], bound: 2 }] });
  const b = initial('line', [group('b', [member('L', false)], 'line', -1)], { guards: [{ terms: [{ variable: 'b', coefficient: -1 }], bound: -6 }] });
  assert.equal(compileState(model, a).key, compileState(model, b).key);
});

test('Des convois identiques renommés et réordonnés produisent la même clé', () => {
  const e = examples[0], model = compileNetwork(e.definition), a = copy(e.initial), b = copy(a);
  b.groups.reverse(); b.groups[0].id = 'other-1'; b.groups[1].id = 'other-2';
  assert.equal(compileState(model, a).key, compileState(model, b).key);
});

test('Attelé et simplement au contact sont deux états distincts ; les extrémités sont identifiées', () => {
  const model = line([loco('L'), wagon('W')], 2);
  const coupled = compileState(model, initial('line', [group('train', [member('L'), member('W', false)], 'line')]));
  assert(evaluateAbstractGoal(coupled, { type: 'coupled', a: { vehicle: 'L', end: 'front' }, b: { vehicle: 'W', end: 'front' } }));
  const detached = compileState(model, initial('line', [group('a', [member('L')], 'line'), group('b', [member('W', false)], 'line')], { tracks: { line: { order: [{ group: 'a', step: 0 }, { group: 'b', step: 0 }], separation: ['touch'] } } }));
  assert.equal(detached.couplings.length, 0); assert.equal(detached.contacts.length, 1); assert.notEqual(coupled.key, detached.key);
});

test('Les dételés peuvent se toucher, mais un espace strict requiert une capacité supplémentaire', () => {
  const model = line([wagon('A'), wagon('B')], 2);
  const state = initial('line', [group('a', [member('A')], 'line'), group('b', [member('B')], 'line')], { tracks: { line: { order: [{ group: 'a', step: 0 }, { group: 'b', step: 0 }], separation: ['gap'] } } });
  assert.throws(() => compileState(model, state), /métriquement impossible/);
  state.tracks.line.separation = ['touch']; assert(compileState(model, state).zone.feasible);
});

test('L’ordre et les attelages sont indépendants : inverser deux wagons change l’état', () => {
  const model = line([wagon('A'), wagon('B')]);
  const a = initial('line', [group('g', [member('A'), member('B')], 'line')]);
  const b = initial('line', [group('g', [member('B'), member('A')], 'line')]);
  assert.notEqual(compileState(model, a).key, compileState(model, b).key);
});

test('Pas de traversée directe entre les branches d’un Y et pas de demi-tour dans un port', () => {
  const model = compileNetwork(examples[0].definition);
  assert.equal(matchingRoutes(model, end('J', 'main'), end('J', 'siding')).length, 0);
  assert.equal(matchingRoutes(model, end('J', 'stem'), end('J', 'stem')).length, 0);
  assert.equal(matchingRoutes(model, end('J', 'stem'), end('J', 'siding')).length, 1);
});

test('Un aiguillage libre n’ajoute pas deux états artificiels', () => {
  const e = examples[0], model = compileNetwork(e.definition);
  assert.deepEqual(compileState(model, e.initial).locks, {});
  const bad = copy(e.initial); bad.locks = { J: 'siding' };
  assert.throws(() => compileState(model, bad), /libre/);
});

test('Une locomotive peut chevaucher une frontière ; ses marges restent un intervalle', () => {
  const model = joined();
  const s = compileState(model, initial('joined', [{ id: 'g', members: [member('L')], path: [{ segment: 'a', direction: 1 }, { segment: 'b', direction: 1 }], cuts: [{ kind: 'body', vehicle: 'L' }] }]));
  assert.deepEqual(s.vehicles.get('L').segments, ['a', 'b']);
  assert.equal(s.locks.J, 'through');
  assert(!s.zone.accepts({ g: 2 })); assert(s.zone.accepts({ g: 4.5 })); assert(!s.zone.accepts({ g: 6 }));
});

test('Un attelage exactement sur la frontière verrouille aussi le passage', () => {
  const model = joined([loco('L', 2), wagon('W', 2)]);
  const s = compileState(model, initial('joined', [{ id: 'g', members: [member('L'), member('W')], path: [{ segment: 'a', direction: 1 }, { segment: 'b', direction: 1 }], cuts: [{ kind: 'coupling', after: 'L' }] }]));
  assert(s.zone.accepts({ g: 4 })); assert(!s.zone.accepts({ g: 4.5 }));
  assert.deepEqual(s.vehicles.get('L').segments, ['a']); assert.deepEqual(s.vehicles.get('W').segments, ['b']);
  assert.equal(s.locks.J, 'through');
});

test('Garage trop court : un engagement partiel est admissible, le rangement complet ne l’est pas', () => {
  const model = joined([loco('L', 4)], [6, 2]);
  assert.throws(() => compileState(model, initial('joined', [group('g', [member('L')], 'b')])), /métriquement impossible/);
  const partial = compileState(model, initial('joined', [{ id: 'g', members: [member('L')], path: [{ segment: 'a', direction: 1 }, { segment: 'b', direction: 1 }], cuts: [{ kind: 'body', vehicle: 'L' }], ends: { end: 'at-port' } }]));
  assert(partial.zone.accepts({ g: 4 })); assert.equal(partial.locks.J, 'through');
});

test('La restriction de pont concerne aussi un wagon qui le chevauche partiellement', () => {
  const e = copy(examples[1]);
  const model = compileNetwork(e.definition), good = copy(e.initial);
  good.groups[0] = group('locomotive', [member('L')], 'bridge'); assert(compileState(model, good));
  const bad = copy(e.initial); bad.groups[1] = { id: 'blue', members: [member('X')], path: [{ segment: 'left', direction: 1 }, { segment: 'bridge', direction: 1 }], cuts: [{ kind: 'body', vehicle: 'X' }] };
  assert.throws(() => compileState(model, bad), /interdit/);
});

test('Le sens obtenu après un parcours en boucle ne se perd pas dans la normalisation', () => {
  const e = examples[1], model = compileNetwork(e.definition), a = copy(e.initial), b = copy(e.initial);
  b.groups[0].members[0].forward = true;
  assert.notEqual(compileState(model, a).key, compileState(model, b).key);
  assert(evaluateAbstractGoal(compileState(model, b), { type: 'orientation', vehicle: 'L', segment: 'main', direction: 1 }));
});

test('Les objectifs portent sur une voie et une formation, sans position de dessin', () => {
  const e = examples[0], model = compileNetwork(e.definition), target = copy(e.initial);
  target.groups[0].path[0].segment = 'east'; target.groups[1].path[0].segment = 'west';
  const s = compileState(model, target); assert(evaluateAbstractGoal(s, e.goal));
  target.groups[0].members.at(-1).forward = false;
  assert(!evaluateAbstractGoal(compileState(model, target), e.goal));
});

test('Une rame Inglenook peut être définie sur plusieurs tronçons, sans tenir dans le tiroir', () => {
  const e = copy(examples[3]), model = compileNetwork(e.definition);
  const state = initial(e.id, [
    { id: 'goalTrain', members: [member('L', false), ...['C', 'R', 'M', 'Y', 'G'].map(id => member(id))], path: [{ segment: 'head', direction: 1 }, { segment: 'upper', direction: 1 }], cuts: [{ kind: 'coupling', after: 'L' }] },
    group('other', ['B', 'O', 'D'].map(id => member(id)), 'middle')
  ]);
  const s = compileState(model, state); assert(evaluateAbstractGoal(s, e.goal)); assert.equal(s.locks.J, 'upper');
});

test('Un attelage interdit à l’avant d’une locomotive est une règle de matériel', () => {
  const model = line([{ ...loco('L'), front: { coupler: false } }, wagon('W')]);
  assert.throws(() => compileState(model, initial('line', [group('g', [member('L'), member('W')], 'line')])), /extrémité/);
  assert(compileState(model, initial('line', [group('g', [member('L', false), member('W')], 'line')])));
});

test('Contact à travers une jonction : seuls les passages autorisés peuvent relier les extrémités', () => {
  const model = joined([wagon('A'), wagon('B')]);
  const state = initial('joined', [group('a', [member('A')], 'a'), group('b', [member('B')], 'b')], { contacts: [{ a: { vehicle: 'A', end: 'front' }, b: { vehicle: 'B', end: 'rear' } }] });
  const s = compileState(model, state); assert(s.zone.accepts({ a: 5, b: 0 })); assert.equal(s.couplings.length, 0);
});

test('Ni dessin, ni oubli, ni doublon, ni saut entre voies ne sont acceptés', () => {
  const e = examples[1];
  const graphical = copy(e.definition); graphical.junctions[0].x = 50;
  assert.throws(() => compileNetwork(graphical), /graphique/);
  const model = compileNetwork(e.definition), a = copy(e.initial); a.groups.pop();
  assert.throws(() => compileState(model, a), /exactement une fois/);
  const b = copy(e.initial); b.groups[1].members[0].vehicle = 'L';
  assert.throws(() => compileState(model, b), /dupliqué/);
  const c = copy(e.initial); c.groups[0].path.push({ segment: 'bridge', direction: 1 }); c.groups[0].cuts.push({ kind: 'body', vehicle: 'L' });
  assert.throws(() => compileState(model, c), /discontinu/);
  const d = copy(e.initial); d.positions = {};
  assert.throws(() => compileState(model, d), /placement/);
});

test('L’ordre de plusieurs convois sur une voie est obligatoire et contraint les marges', () => {
  const model = line([wagon('A', 2), wagon('B', 2)], 5);
  const state = initial('line', [group('a', [member('A')], 'line'), group('b', [member('B')], 'line', -1)]);
  assert.throws(() => compileState(model, state), /Ordre/);
  state.tracks = { line: { order: [{ group: 'a', step: 0 }, { group: 'b', step: 0 }], separation: ['gap'] } };
  const s = compileState(model, state); assert(s.zone.accepts({ a: 0, b: 0 })); assert(!s.zone.accepts({ a: 1, b: 1 }));
});

test('Une garde de dégagement ne peut être supprimée sous prétexte que l’ordre est identique', () => {
  const model = line(), a = initial('line', [group('g', [member('L')], 'line')]);
  const b = copy(a); b.guards = [{ terms: [{ variable: 'g', coefficient: 1 }], bound: 1 }];
  assert.notEqual(compileState(model, a).key, compileState(model, b).key);
});

test('Une file de capacité deux décrit les deux insertions et le déplacement induit de son occupant', () => {
  const model = compileNetwork({ version: 1, id: 'queue', rules: { pushing: 'contact' }, junctions: [buffer('W'), link('A', 'left', 'queue'), link('B', 'queue', 'right'), buffer('E')], segments: [edge('left', end('W'), end('A', 'left'), 4), edge('queue', end('A', 'queue'), end('B', 'queue'), 2), edge('right', end('B', 'right'), end('E'), 4)], stock: [loco('L'), wagon('A'), wagon('B')] });
  const before = compileState(model, initial('queue', [group('la', [member('L'), member('A')], 'left'), group('b', [member('B')], 'queue')]));
  for (const b of [0, .25, .75, 1]) assert(before.zone.accepts({ la: 0, b }));
  const fromLeft = compileState(model, initial('queue', [
    { id: 'la', members: [member('L'), member('A')], path: [{ segment: 'left', direction: 1 }, { segment: 'queue', direction: 1 }], cuts: [{ kind: 'coupling', after: 'L' }] },
    group('b', [member('B')], 'queue')
  ], { tracks: { queue: { order: [{ group: 'la', step: 1 }, { group: 'b', step: 0 }], separation: ['touch'] } } }));
  const fromRight = compileState(model, initial('queue', [
    { id: 'al', members: [member('A'), member('L', false)], path: [{ segment: 'queue', direction: 1 }, { segment: 'right', direction: 1 }], cuts: [{ kind: 'coupling', after: 'A' }] },
    group('b', [member('B')], 'queue')
  ], { tracks: { queue: { order: [{ group: 'b', step: 0 }, { group: 'al', step: 0 }], separation: ['touch'] } } }));
  assert(fromLeft.zone.accepts({ la: 3, b: 1 }));
  assert(fromRight.zone.accepts({ al: 1, b: 0 }));
  assert.notEqual(fromLeft.key, fromRight.key);
  assert(evaluateAbstractGoal(fromLeft, { type: 'orderOnSegment', segment: 'queue', direction: 1, order: ['A', 'B'] }));
  assert(evaluateAbstractGoal(fromRight, { type: 'orderOnSegment', segment: 'queue', direction: 1, order: ['B', 'A'] }));
  // These are admissible configurations, not an assertion that an unpowered
  // wagon translated freely or that a whole transition has been planned.
});

test('Deux trains ne peuvent partager le même cœur de croisement, même sur des rails distincts', () => {
  const definition = { version: 1, id: 'diamond', junctions: [buffer('W'), buffer('E'), buffer('N'), buffer('S'), { id: 'J', kind: 'crossing', ports: ['W', 'E', 'N', 'S'], modes: [{ id: 'through', routes: [{ ports: ['W', 'E'], resource: 'crossing' }, { ports: ['N', 'S'], resource: 'crossing' }] }] }], segments: [edge('west', end('W'), end('J', 'W'), 3), edge('east', end('J', 'E'), end('E'), 3), edge('north', end('N'), end('J', 'N'), 3), edge('south', end('J', 'S'), end('S'), 3)], stock: [loco('L', 2), loco('M', 2)] };
  const state = initial('diamond', [
    { id: 'a', members: [member('L')], path: [{ segment: 'west', direction: 1 }, { segment: 'east', direction: 1 }], cuts: [{ kind: 'body', vehicle: 'L' }] },
    { id: 'b', members: [member('M')], path: [{ segment: 'north', direction: 1 }, { segment: 'south', direction: 1 }], cuts: [{ kind: 'body', vehicle: 'M' }] }
  ]);
  assert.throws(() => compileState(compileNetwork(definition), state), /même ressource/);
  definition.junctions.at(-1).modes[0].routes[1].resource = 'independent-level';
  assert(compileState(compileNetwork(definition), state));
});

test('Les règles de poussée font partie de l’identité du problème', () => {
  const original = copy(examples[0].definition), changed = copy(original);
  changed.rules = { pushing: 'contact' };
  assert.notEqual(compileNetwork(original).signature, compileNetwork(changed).signature);
});

test('La description inverse d’un convoi chevauchant deux voies garde la même clé', () => {
  const model = joined([loco('L', 2), wagon('W', 2)]);
  const a = initial('joined', [{ id: 'g', members: [member('L'), member('W')], path: [{ segment: 'a', direction: 1 }, { segment: 'b', direction: 1 }], cuts: [{ kind: 'coupling', after: 'L' }] }]);
  const b = initial('joined', [{ id: 'other', members: [member('W', false), member('L', false)], path: [{ segment: 'b', direction: -1 }, { segment: 'a', direction: -1 }], cuts: [{ kind: 'coupling', after: 'W' }] }]);
  assert.equal(compileState(model, a).key, compileState(model, b).key);
});

test('Un mode contraire au passage occupé est refusé', () => {
  const e = copy(examples[0]), model = compileNetwork(e.definition);
  e.initial.groups[0] = { id: 'trainA', members: [member('A2'), member('A1'), member('LA')], path: [{ segment: 'west', direction: 1 }, { segment: 'east', direction: 1 }], cuts: [{ kind: 'body', vehicle: 'LA' }] };
  e.initial.tracks = { east: { order: [{ group: 'trainA', step: 1 }, { group: 'trainB', step: 0 }], separation: ['gap'] } };
  const valid = compileState(model, e.initial); assert.equal(valid.locks.J, 'main');
  e.initial.locks = { J: 'siding' };
  assert.throws(() => compileState(model, e.initial), /incompatibles/);
});

test('La présence d’une locomotive en panne ne fournit pas de motorisation', () => {
  const model = line([{ ...loco('L'), powered: false }]);
  assert.deepEqual(compileState(model, initial('line', [group('g', [member('L')], 'line')])).poweredGroups, []);
});

test('Hauteur, masse par véhicule et interdictions nominatives sont vérifiées', () => {
  const definition = { version: 1, id: 'restricted', junctions: [buffer('A'), buffer('B')], segments: [edge('line', end('A'), end('B'), 10, { maxHeight: 2, maxMass: 5 })], stock: [{ ...wagon('W'), height: 1, mass: 3 }] };
  const state = initial('restricted', [group('g', [member('W')], 'line')]);
  assert(compileState(compileNetwork(definition), state));
  definition.stock[0].mass = 6;
  assert.throws(() => compileState(compileNetwork(definition), state), /interdit/);
  definition.stock[0].mass = 3; definition.stock[0].height = 3;
  assert.throws(() => compileState(compileNetwork(definition), state), /interdit/);
  definition.stock[0].height = 1; definition.segments[0].admits.excluded = ['W'];
  assert.throws(() => compileState(compileNetwork(definition), state), /interdit/);
});

test('Les objectifs mal référencés ne passent pas silencieusement pour non atteints', () => {
  const model = line(), s = compileState(model, initial('line', [group('g', [member('L')], 'line')]));
  assert.throws(() => evaluateAbstractGoal(s, { type: 'onSegment', vehicle: 'missing', segment: 'line' }), /inconnu/);
  assert.throws(() => evaluateAbstractGoal(s, { type: 'formation', order: ['L'], segment: 'line', direction: 0 }), /invalide/);
  assert.throws(() => evaluateAbstractGoal(s, { type: 'position', cell: 'line:3' }), /Prédicat/);
});

test('Un anneau d’attelages n’est pas assimilé à une chaîne ouverte', () => {
  const model = line([wagon('A'), wagon('B')]);
  const state = initial('line', [group('g', [member('A'), member('B')], 'line')], { contacts: [{ a: { vehicle: 'A', end: 'rear' }, b: { vehicle: 'B', end: 'front' } }] });
  assert.throws(() => compileState(model, state), /boucle d’attelages/);
});
