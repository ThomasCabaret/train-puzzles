import test from 'node:test';
import assert from 'node:assert/strict';
import { solveZone } from '../model/zone.js';

const unary = (variable, coefficient, bound, strict = false) => ({ terms: [{ variable, coefficient }], bound, strict });
const pair = (a, sa, b, sb, bound, strict = false) => ({ terms: [{ variable: a, coefficient: sa }, { variable: b, coefficient: sb }], bound, strict });

test('Zone continue : un intervalle complet, sans choisir d’indice de position', () => {
  const zone = solveZone(['q'], [unary('q', -1, 0), unary('q', 1, 4)]);
  assert(zone.feasible);
  for (const q of [0, .125, .5, Math.PI, 4]) assert(zone.accepts({ q }));
  assert.equal(zone.accepts({ q: 4.1 }), false);
  assert.deepEqual(zone.bounds('q'), { lower: -0, lowerStrict: false, upper: 4, upperStrict: false });
});

test('Une borne ouverte interdit le contact mais permet des marges fractionnaires', () => {
  const zone = solveZone(['q'], [unary('q', -1, 0, true), unary('q', 1, 1, true)]);
  assert(zone.feasible); assert(!zone.accepts({ q: 0 })); assert(!zone.accepts({ q: 1 }));
  assert(zone.accepts({ q: .5 })); assert(zone.accepts(zone.witness()));
});

test('Détection de contradictions de longueur et d’un contact strictement impossible', () => {
  assert(!solveZone(['q'], [unary('q', 1, 1), unary('q', -1, -2)]).feasible);
  assert(!solveZone(['q'], [unary('q', 1, 1, true), unary('q', -1, -1)]).feasible);
});

test('Deux convois orientés en sens opposés demandent aussi des contraintes de somme', () => {
  const zone = solveZone(['a', 'b'], [unary('a', -1, 0), unary('b', -1, 0), pair('a', 1, 'b', 1, 2)]);
  assert(zone.accepts({ a: .75, b: 1.25 })); assert(!zone.accepts({ a: 1.5, b: 1.5 }));
  assert(zone.accepts(zone.witness()));
});

test('Les contraintes redondantes et leur ordre ne changent pas la normalisation', () => {
  const constraints = [unary('a', -1, 0), unary('a', 1, 4), unary('b', -1, 0), pair('a', 1, 'b', 1, 5)];
  const a = solveZone(['a', 'b'], constraints);
  const b = solveZone(['b', 'a'], [...constraints.toReversed(), unary('b', 1, 5), unary('a', 1, 9)]);
  assert.equal(a.canonical(), b.canonical([{ variable: 'a', sign: 1, offset: 0 }, { variable: 'b', sign: 1, offset: 0 }]));
});

test('Un changement de convention d’orientation transforme les marges, pas la situation physique', () => {
  const original = solveZone(['a'], [unary('a', -1, 0), unary('a', 1, 2)]);
  const reversed = solveZone(['b'], [unary('b', -1, -6), unary('b', 1, 8)]);
  assert.equal(original.canonical([{ variable: 'a', sign: -1, offset: 8 }]), reversed.canonical());
});

test('Une égalité de contact impliquée par des contraintes est conservée', () => {
  const zone = solveZone(['a', 'b'], [unary('a', -1, 0), unary('b', -1, 0), unary('a', 1, 0), pair('a', -1, 'b', 1, 1), pair('a', 1, 'b', -1, -1)]);
  assert(zone.feasible); assert(zone.accepts({ a: 0, b: 1 })); assert(!zone.accepts({ a: 0, b: 1.01 }));
});

test('Contrôle indépendant de 100 systèmes par énumération rationnelle à deux variables', () => {
  let seed = 316;
  const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
  for (let trial = 0; trial < 100; trial++) {
    const constraints = [unary('a', 1, 2), unary('a', -1, 2), unary('b', 1, 2), unary('b', -1, 2)];
    for (let k = 0; k < 5; k++) constraints.push(random(3) ? pair('a', random(2) ? 1 : -1, 'b', random(2) ? 1 : -1, random(7) - 3, Boolean(random(2))) : unary(random(2) ? 'a' : 'b', random(2) ? 1 : -1, random(5) - 2, Boolean(random(2))));
    const direct = (a, b) => constraints.every(c => { const lhs = c.terms.reduce((s, t) => s + t.coefficient * (t.variable === 'a' ? a : b), 0); return c.strict ? lhs < c.bound : lhs <= c.bound; });
    let enumerated = false;
    for (let a = -16; a <= 16 && !enumerated; a++) for (let b = -16; b <= 16; b++) if (direct(a / 8, b / 8)) { enumerated = true; break; }
    const zone = solveZone(['a', 'b'], constraints);
    assert.equal(zone.feasible, enumerated, JSON.stringify(constraints));
    if (zone.feasible) { const witness = zone.witness(); assert(direct(witness.a, witness.b)); }
  }
});

test('Les unités et les contraintes ont des types explicites, sans coercition de chaînes', () => {
  assert.throws(() => solveZone(['q'], [{ terms: [], bound: '1' }]), /invalide/);
  assert.throws(() => solveZone(['q'], [unary('q', 1, 1, 'false')]), /invalide/);
  assert.throws(() => solveZone(['q'], [unary('q', 1, .1)]), /invalide/);
});
