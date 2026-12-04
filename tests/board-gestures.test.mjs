import test from 'node:test';
import assert from 'node:assert/strict';
import { boardGestures, formationCenter, nearbyDrops, nearestDrop } from '../src/board-gestures.js';

test('Le glisser-déposer choisit une destination accessible à proximité', () => {
  const origin = { x: 0, y: 0 };
  const targets = [{ x: 40, y: 0 }, { x: 40, y: 38 }, { x: 84, y: 0 }];
  assert.equal(nearestDrop({ x: 44, y: 32 }, origin, targets, 28), 1);
  assert.equal(nearestDrop({ x: 81, y: 5 }, origin, targets, 28), 2);
  assert.equal(nearestDrop({ x: 54, y: 80 }, origin, targets, 28), null);
});

test('Ramener la prise au départ annule le déplacement et les destinations à égalité restent stables', () => {
  const origin = { x: 0, y: 0 };
  const targets = [{ x: 40, y: 0 }, { x: 40, y: 0 }];
  assert.equal(nearestDrop({ x: 7, y: 4 }, origin, targets, 30), null);
  assert.equal(nearestDrop({ x: 20, y: 0 }, origin, targets, 30), null);
  assert.equal(nearestDrop({ x: 40, y: 0 }, origin, targets, 30), 0);
});

test('Deux positions avec la même locomotive restent distinctes quand les wagons changent de branche', () => {
  const convoy = (a, b) => formationCenter([{ id: 'L', units: [a] }, { id: 'W', units: [b] }]);
  const origin = convoy({ x: 0, y: 0 }, { x: -40, y: 0 });
  const targets = [
    convoy({ x: 70, y: 0 }, { x: 30, y: -30 }),
    convoy({ x: 70, y: 0 }, { x: 30, y: 30 })
  ];
  assert.equal(nearestDrop({ x: 50, y: -10 }, origin, targets, 28), 0);
  assert.equal(nearestDrop({ x: 50, y: 10 }, origin, targets, 28), 1);
});

test('En cas de centres confondus, la forme de départ départage l’aperçu et les deux choix restent proposés', () => {
  const convoy = (a, b) => formationCenter([{ id: 'L', units: [a] }, { id: 'W', units: [b] }]);
  const origin = convoy({ x: 0, y: 0 }, { x: -40, y: 0 });
  const targets = [
    convoy({ x: 40, y: -20 }, { x: 40, y: 20 }),
    convoy({ x: 60, y: 0 }, { x: 20, y: 0 })
  ];
  assert.equal(nearestDrop({ x: 40, y: 0 }, origin, targets, 28), 1);
  assert.deepEqual(nearbyDrops(targets, 1, 6), [0, 1]);
  assert.equal(nearestDrop({ x: -20, y: 0 }, origin, [origin], 28, 8), null);
  assert.equal(nearestDrop({ x: -8, y: 0 }, origin, [origin], 28, 8), 0);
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
    prepare: () => ({ origin: { x: 45, y: 50 }, targets: [{ x: 95, y: 50 }] }),
    preview: index => activity.push(['preview', index]),
    drop: (index, alternatives, touch) => activity.push(['drop', index, alternatives, touch])
  });
  const fire = (type, x, overStock) => {
    let prevented = false;
    const touch = { identifier: 4, clientX: x, clientY: 50 };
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
  assert.equal(fire('touchmove', 95, true), true);
  fire('touchend', 95, true);
  assert.deepEqual(activity, [['preview', 0], ['preview', null], ['drop', 0, [0], true]]);
  fire('touchstart', 45, true);
  fire('touchend', 45, true);
  assert.deepEqual(activity.at(-1), ['tap', 'L']);
});
