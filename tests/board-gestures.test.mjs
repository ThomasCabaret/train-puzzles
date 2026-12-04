import test from 'node:test';
import assert from 'node:assert/strict';
import { boardGestures } from '../src/board-gestures.js';
import { dropSelector } from '../presentation/drag-destinations.js';
import { gridCatalog } from '../model/grid-catalog.js';
import { GridSession } from '../presentation/grid-session.js';
import { buildGridSolution } from '../presentation/grid-solution.js';
import { drawingFor, formationPoints, gripFraction, vehicleReference } from '../presentation/scene.js';

const point = (x, y) => ({ x, y });
const segment = (id, from, to, length = 10) => ({ id, from: { junction: from }, to: { junction: to }, length });
const road = { unit: 56, tracks: { main: [point(0, 0), point(560, 0)] } };
const slot = (offset, tail = 0, id = 'main') => ({
  segment: id, offset, anchors: [point((offset - 1) * 56, tail), point(offset * 56, 0), point((offset + 1) * 56, 0)]
});

test('Un glissement propose une destination même loin des voies', () => {
  const tracks = [segment('main', 'A', 'B'), segment('other', 'C', 'D')];
  const drawing = { ...road, tracks: { ...road.tracks, other: [point(0, 200), point(560, 200)] } };
  const select = dropSelector([slot(2), slot(3, 0, 'other'), slot(5)], drawing, tracks);
  assert.equal(select(point(50, 320)), 1);
  assert.equal(select(point(510, 5)), 2);
  assert.equal(select(point(0, 0)), 0);
  assert.equal(dropSelector([], drawing, tracks), null);
});

test('Les graduations se succèdent dans les deux sens, même si le pointeur oscille latéralement', () => {
  const offsets = [5, 2, 3, 5, 8, 3];
  const targets = offsets.map((offset, index) => slot(offset, index % 2 ? -40 : 30));
  const select = dropSelector(targets, road, [segment('main', 'A', 'B')]);
  const positions = Array.from({ length: 270 }, (_, i) => point(2 * i, 50 * Math.sin(i)));
  const found = positions.map(p => offsets[select(p)]);
  assert.deepEqual(found, found.toSorted((a, b) => a - b));
  assert.deepEqual([...new Set(found)], [2, 3, 5, 8]);
  assert.deepEqual(positions.toReversed().map(p => offsets[select(p)]), found.toReversed());
});

test('Au croisement, le geste vers le garage change la queue du convoi à locomotive fixe', () => {
  const mode = 'crossing-two', puzzle = gridCatalog[mode], session = new GridSession(puzzle), drawing = drawingFor(puzzle);
  const [split, move] = buildGridSolution(mode);
  session.toggle(split.action);
  session.commit(move.choice);
  const vehicle = 'LA', { logical, placement } = session;
  const center = vehicleReference(logical, placement, vehicle, .5);
  const marker = drawing.tracks[center.segment][0];
  const pickup = point(marker.x + center.offset * drawing.unit, marker.y);
  const grip = gripFraction(logical, placement, vehicle, pickup, drawing);
  assert(Math.abs(grip - .5) < 1e-8);
  const choices = session.plan(vehicle).choices;
  const targets = choices.map(({ logical, placement, group }) => ({
    ...vehicleReference(logical, placement, vehicle, grip),
    anchors: formationPoints(logical, placement, group, drawing)
  }));
  const select = dropSelector(targets, drawing, session.model.definition.segments);
  const fork = drawing.tracks.east[0];
  const x = fork.x + 3.5 * drawing.unit;
  const upper = select(point(x, fork.y - 10)), lower = select(point(x, fork.y + 10));
  assert.notEqual(upper, lower);
  for (const index of [upper, lower]) {
    assert.equal(targets[index].segment, 'east');
    assert(Math.abs(targets[index].offset - 3.5) < 1e-8);
  }
  assert(choices[upper].logical.groups.get(choices[upper].group).path.some(step => step.segment === 'lead'));
  assert(choices[lower].logical.groups.get(choices[lower].group).path.some(step => step.segment === 'west'));
  assert.equal(select(point(x, fork.y)), Math.min(upper, lower));
});

test('Un point de prise sur la traverse est partagé par les branches', () => {
  const tracks = [segment('main', 'A', 'J', 2), segment('upper', 'J', 'B', 1), segment('lower', 'J', 'C', 1)];
  const drawing = { unit: 56, tracks: {
    main: [point(-112, 0), point(0, 0)],
    upper: [point(0, 0), point(56, 0)], lower: [point(0, 0), point(56, 0)]
  } };
  const select = dropSelector([
    { segment: 'upper', offset: 0, anchors: [point(-25, 0), point(0, 0), point(23, -12)] },
    { segment: 'lower', offset: 0, anchors: [point(-25, 0), point(0, 0), point(20, 25)] }
  ], drawing, tracks);
  assert.equal(select(point(0, -12)), 0);
  assert.equal(select(point(0, 15)), 1);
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
  const stage = { getBoundingClientRect: () => ({ left: 0, right: 200, top: 0, bottom: 200 }),
    scrollWidth: 200, clientWidth: 200, scrollHeight: 200, clientHeight: 200, scrollLeft: 0, scrollTop: 0 };
  let nextFrame, zoomed = false;
  const board = {
    closest: () => stage,
    addEventListener(type, handler, options) { handlers[type] = { handler, options }; },
    classList: { add() {}, remove() {} },
    getScreenCTM: () => ({ a: 1, inverse: () => ({}) })
  };
  const globals = {
    window: { addEventListener() {}, scrollY: 0 },
    DOMPoint: class { constructor(x, y) { this.x = x; this.y = y; } matrixTransform() { return this; } },
    requestAnimationFrame: callback => { nextFrame = callback; return 1; },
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
  boardGestures(board, {
    canDrag: () => true,
    panInBoard: () => zoomed,
    tap: vehicle => activity.push(['tap', vehicle]),
    prepare(vehicle, pickup) {
      assert.equal(vehicle, 'L');
      assert.equal(pickup.x, 45);
      assert.equal(pickup.y, 50);
      return () => 0;
    },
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
  zoomed = true;
  stage.scrollWidth = stage.scrollHeight = 400;
  fire('touchstart', 45, true);
  fire('touchmove', 195, true, 195);
  nextFrame();
  assert(stage.scrollLeft > 0);
  assert(stage.scrollTop > 0);
  fire('touchend', 195, true, 195);
  assert.deepEqual(activity.at(-1), ['drop', 0]);
});
