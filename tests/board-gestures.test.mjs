import test from 'node:test';
import assert from 'node:assert/strict';
import { boardGestures, nearestDrop } from '../src/board-gestures.js';
import { formationPoints } from '../presentation/scene.js';

const point = (x, y) => ({ x, y });
const formation = (x, y) => [point(x - 20, y), point(x, y), point(x + 20, y)];

test('Un glissement propose une destination même loin des voies', () => {
  const targets = [formation(50, 0), formation(50, 38), formation(140, 0)];
  assert.equal(nearestDrop(point(50, 320), targets, 56), 1);
  assert.equal(nearestDrop(point(310, 5), targets, 56), 2);
  assert.equal(nearestDrop(point(0, 0), targets, 56), 0);
  assert.equal(nearestDrop(point(0, 0), [], 56), null);
});

test('Une extrémité proche compte autant que le milieu', () => {
  const targets = [formation(100, 0), formation(80, 14)];
  assert.equal(nearestDrop(point(80, 0), targets, 56), 0);
});

test('Les autres points départagent les branches qui partagent le même point le plus proche', () => {
  for (const middle of [1, 20]) {
    const targets = [
      [point(0, 0), point(20, -middle), point(40, -30)],
      [point(0, 0), point(20, middle), point(40, 30)]
    ];
    assert.equal(nearestDrop(point(1, -2), targets, 56), 0);
    assert.equal(nearestDrop(point(1, 2), targets, 56), 1);
    assert.equal(nearestDrop(point(1, 0), targets, 56), 0);
    assert.equal(nearestDrop(point(1, 0), targets.map(target => target.toReversed()), 56), 0);
  }
  const sameMidpoint = [[point(0, 0), point(20, 0), point(40, -20)], [point(0, 0), point(20, 0), point(40, 20)]];
  assert.equal(nearestDrop(point(1, 2), sameMidpoint, 56), 1);
});

test('Le milieu d’un convoi suit les voies qu’il occupe', () => {
  const drawing = { unit: 56, tracks: { a: [point(0, 0), point(112, 0)], b: [point(112, 0), point(112, 112)] } };
  const model = { segmentById: { a: { length: 2 }, b: { length: 2 } } };
  const path = [{ segment: 'a', direction: 1 }, { segment: 'b', direction: 1 }];
  const logical = { model, groups: new Map([['L', { path, total: 2 }]]) };
  assert.deepEqual(formationPoints(logical, { L: 1 }, 'L', drawing), [point(56, 0), point(112, 0), point(112, 56)]);
});

test('Le toucher sur un véhicule réserve le geste et conserve le défilement sur le fond', t => {
  const handlers = {}, activity = [];
  const stage = { getBoundingClientRect: () => ({ left: 0, right: 200, top: 0, bottom: 200 }), scrollWidth: 200, clientWidth: 200 };
  const board = {
    closest: () => stage,
    addEventListener(type, handler, options) { handlers[type] = { handler, options }; },
    classList: { add() {}, remove() {} },
    getScreenCTM: () => ({ a: 1, inverse: () => ({}) })
  };
  const globals = {
    window: { addEventListener() {}, scrollY: 0 },
    DOMPoint: class { constructor(x, y) { this.x = x; this.y = y; } matrixTransform() { return this; } },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {}
  };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  boardGestures(board, 56, {
    canDrag: () => true,
    tap: vehicle => activity.push(['tap', vehicle]),
    prepare: () => [formation(95, 50)],
    preview: index => activity.push(['preview', index]),
    drop: index => activity.push(['drop', index])
  });
  const fire = (type, x, overStock, y = 50) => {
    let prevented = false;
    const touch = { identifier: 4, clientX: x, clientY: y };
    const target = { closest: selector => overStock && selector === '[data-vehicle]' ? { dataset: { vehicle: 'L' } } : null };
    handlers[type].handler({
      target, touches: type === 'touchend' ? [] : [touch], changedTouches: [touch],
      cancelable: true, preventDefault() { prevented = true; }
    });
    return prevented;
  };
  assert.equal(handlers.touchstart.options.passive, false);
  assert.equal(fire('touchstart', 45, false), false);
  assert.equal(fire('touchstart', 45, true), true);
  assert.equal(fire('touchmove', 195, true, 195), true);
  assert.deepEqual(activity, [['preview', 0]]);
  fire('touchmove', 205, true, 195);
  assert.deepEqual(activity.at(-1), ['preview', null]);
  fire('touchmove', 195, true, 195);
  assert.deepEqual(activity.at(-1), ['preview', 0]);
  fire('touchend', 195, true, 195);
  assert.deepEqual(activity.slice(-2), [['preview', null], ['drop', 0]]);
  fire('touchstart', 45, true);
  fire('touchend', 45, true);
  assert.deepEqual(activity.at(-1), ['tap', 'L']);
});
