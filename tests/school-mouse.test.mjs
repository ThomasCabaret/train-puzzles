import test from 'node:test';
import assert from 'node:assert/strict';
import { SchoolYSession, SchoolTriangleSession } from '../presentation/session.js';
import { schoolYDrawing, schoolTriangleDrawing, stockDrawing, scene, animationScene } from '../presentation/scene.js';
import { buildSchoolSolution } from '../presentation/school-solution.js';
import { schoolScenarios } from '../presentation/school-scenarios.js';
import { bodyCollisions, validateDrawing } from '../presentation/safety.js';
import { compileState } from '../model/state.js';
import { compileNetwork } from '../model/network.js';
import { group, member } from '../model/examples.js';
import { condition } from '../presentation/placement.js';
import { replay, search } from '../model/search.js';

const same = (a, b) => {
  for (const v of a) for (const key of ['center', 'front', 'rear']) for (const axis of ['x', 'y']) {
    assert(Math.abs(v[key][axis] - b.find(x => x.id === v.id)[key][axis]) < 1e-6);
  }
};

for (const [second, Session, drawing] of [[false, SchoolYSession, schoolYDrawing], [true, SchoolTriangleSession, schoolTriangleDrawing]]) {
  test(`Y ${second ? 2 : 1} : la restriction est propre au bon tiroir`, () => {
    const s = new Session(), segment = second ? 'west' : 'north';
    assert.equal(s.model.segmentById[segment].length, 1);
    assert.equal(s.model.stockById.L.length, 2);
    const solo = structuredClone(s.puzzle.definition); solo.stock = solo.stock.filter(v => v.id === 'L');
    assert.throws(() => compileState(compileNetwork(solo), { version: 1, puzzle: s.puzzle.id, groups: [group('loco', [member('L')], segment)] }), /métriquement impossible/);
    const wagon = structuredClone(s.puzzle.definition); wagon.stock = wagon.stock.filter(v => v.id === 'X');
    assert(compileState(compileNetwork(wagon), { version: 1, puzzle: s.puzzle.id, groups: [group('wagon', [member('X')], segment)] }));
    if (second) assert.equal(s.model.segmentById.north.length, 4);
    else assert.deepEqual(['west', 'east'].map(id => s.model.segmentById[id].length), [5, 5]);
    assert(validateDrawing(s.model, drawing));
    const collapsed = structuredClone(drawing);
    collapsed.tracks.right = structuredClone(drawing.tracks.left).reverse();
    assert(bodyCollisions(scene(s.logical, s.placement, collapsed)).length > 0, 'Un dessin superposant les deux bras doit être détecté comme collision');
    const crossingArms = { version: 1, puzzle: s.puzzle.id, groups: [{ id: 'loco', members: [member('L')], path: [{ segment: 'left', direction: 1 }, { segment: 'right', direction: 1 }], cuts: [{ kind: 'body', vehicle: 'L' }] }] };
    assert.throws(() => compileState(compileNetwork(solo), crossingArms), /passage interdit/);
  });

  test(`Y ${second ? 2 : 1} : solution symbolique rejouée, puis destinations publiques et dessins sans collision`, { timeout: 60000 }, () => {
    const s = new Session(), start = condition(s.logical, s.placement);
    assert(replay(s.model, start.state, schoolScenarios[s.puzzle.id].actions, s.puzzle.goal).solved);
    const steps = buildSchoolSolution(second); let partial = 0;
    for (const step of steps) {
      const before = scene(s.logical, s.placement, drawing);
      if (step.type === 'coupling') {
        s.toggle(step.action); same(before, scene(s.logical, s.placement, drawing)); continue;
      }
      // The demo really uses one of the destinations offered to a player.
      assert(s.plan('L').choices.some(c => c.startKey === step.choice.startKey && JSON.stringify(c.placement) === JSON.stringify(step.choice.placement) && c.logical.key === step.choice.logical.key));
      partial += step.choice.kind === 'partial';
      for (const leg of step.choice.legs) {
        same(scene(leg.from.logical, leg.from.placement, drawing), animationScene(leg, 0, drawing));
        same(scene(leg.to.logical, leg.to.placement, drawing), animationScene(leg, 1, drawing));
        const frozen = scene(leg.from.logical, leg.from.placement, drawing).filter(v => v.group !== leg.action.group);
        for (let i = 0; i <= 160; i++) {
          const frame = animationScene(leg, i / 160, drawing);
          same(frozen, frame.filter(v => v.group !== leg.action.group));
          assert.deepEqual(bodyCollisions(frame, stockDrawing.outlineWidth + .01), [], `${s.puzzle.id} ${step.label} image ${i}`);
        }
      }
      s.commit(step.choice);
    }
    assert(s.solved); assert(s.engineAtStart);
    assert.equal(s.placement[s.groupOf('L')], 2);
    if (second) assert(partial > 0);
    const restored = new Session(s.serialize()); assert.deepEqual(restored.snapshot(), s.snapshot()); assert(restored.solved);
    s.undo(); assert(!s.solved); assert(!s.engineAtStart);
  });
}

test('Recherche fraîche du premier dessin depuis le modèle, sans géométrie', { timeout: 60000 }, () => {
  const s = new SchoolYSession();
  const result = search(s.model, s.logical, s.puzzle.goal, { maxStates: 20000, maxMs: 55000 });
  assert.equal(result.status, 'solved');
  assert(replay(s.model, s.puzzle.initial, result.actions, s.puzzle.goal).solved);
});
