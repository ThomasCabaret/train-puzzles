import test from 'node:test';
import assert from 'node:assert/strict';
import { BridgeSession, CrossingSession } from '../presentation/session.js';
import { buildBridgeSolution } from '../presentation/bridge-solution.js';
import { buildCrossingSolution } from '../presentation/solution.js';
import { scene, animationScene, bridgeDrawing, crossingDrawing, stockDrawing } from '../presentation/scene.js';
import { measureRail } from '../presentation/rail-geometry.js';
import { bodyCollisions, validateDrawing } from '../presentation/safety.js';
import { matchingRoutes, compileNetwork } from '../model/network.js';
import { compileState } from '../model/state.js';
import { group, member } from '../model/examples.js';
import { moves } from '../model/transitions.js';
import { condition } from '../presentation/placement.js';

const same = (a, b) => { for (const id of a.map(v => v.id)) for (const key of ['center', 'front', 'rear']) for (const axis of ['x', 'y']) assert(Math.abs(a.find(v => v.id === id)[key][axis] - b.find(v => v.id === id)[key][axis]) < 1e-6); };

test('La zone de dégagement occupée réserve les points ; le garage utile reste de capacité trois', () => {
  const s = new CrossingSession();
  const logical = compileState(s.model, { version: 1, puzzle: s.puzzle.id, groups: [group('parked', [member('LA')], 'lead'), group('left', [member('A2'), member('A1')], 'west'), group('right', [member('LB', false), member('B1', false), member('B2', false)], 'east')] });
  const fixed = condition(logical, { parked: .5, left: 0, right: 8 });
  assert.equal(fixed.locks.J, 'siding');
  assert([...moves(fixed, 'right', -1)].every(t => !t.state.vehicles.get('LB').segments.includes('west')));
  assert.equal(s.model.segmentById.siding.length, 3);
  const definition = structuredClone(s.model.definition), lead = definition.segments.find(s => s.id === 'lead');
  lead.reserves[0].ports.reverse();
  assert.equal(compileNetwork(definition).signature, s.model.signature);
  lead.reserves[0].ports = ['stem', 'stem'];
  assert.throws(() => compileNetwork(definition), /Réservation/);
});

test('Pont : la jonction continue vers la gauche, sans virage aigu principale → arc droit', () => {
  const s = new BridgeSession();
  assert.equal(s.model.segmentById.main.length, 4);
  assert.equal(matchingRoutes(s.model, { junction: 'J', port: 'main' }, { junction: 'J', port: 'right' }).length, 0);
  assert(matchingRoutes(s.model, { junction: 'J', port: 'main' }, { junction: 'J', port: 'left' }).length);
  assert(matchingRoutes(s.model, { junction: 'J', port: 'right' }, { junction: 'J', port: 'left' }).length);
  assert(validateDrawing(s.model, bridgeDrawing));
  const broken = structuredClone(bridgeDrawing);
  broken.tracks.main[1].y += 8;
  assert.throws(() => validateDrawing(s.model, broken), /Tangentes non alignées/);
  const stretched = structuredClone(bridgeDrawing);
  stretched.tracks.main.at(-1).x += 10;
  assert.throws(() => validateDrawing(s.model, stretched), /Échelle de longueur incohérente/);
});

test('Un déplacement entre deux positions d’intérêt sur la même voie est une vraie étape, sans recaler les wagons', () => {
  const s = new BridgeSession(), original = s.snapshot(), coarse = s.refined.abstractKey, fine = s.refined.key, frozen = scene(s.logical, s.placement, bridgeDrawing).filter(v => v.id !== 'L');
  const plan = s.plan('L'), move = plan.choices.find(c => c.segment === 'main' && c.stop?.id === 'middle');
  assert(move); assert(move.placement.locomotive < original.placement.locomotive);
  assert.deepEqual(move.logical.groups.get('locomotive').path.map(({ segment }) => segment), ['main']);
  s.commit(move); assert.equal(s.count, 1);
  assert.equal(s.refined.abstractKey, coarse); assert.notEqual(s.refined.key, fine);
  same(frozen, scene(s.logical, s.placement, bridgeDrawing).filter(v => v.id !== 'L'));
  const restored = new BridgeSession(s.serialize()); assert.deepEqual(restored.snapshot(), s.snapshot());
  s.undo(); assert.deepEqual(s.snapshot(), original);
});

for (const [label, Session, build, drawing] of [['pont', BridgeSession, buildBridgeSolution, bridgeDrawing], ['croisement', CrossingSession, buildCrossingSolution, crossingDrawing]]) test(`Solution ${label} : poses continues, wagons immobiles, enveloppes sans collision`, { timeout: 60000 }, () => {
  const session = new Session(); let tunnel = 0;
  assert(validateDrawing(session.model, drawing));
  for (const step of build()) {
    if (step.type === 'coupling') { session.toggle(step.action); continue; }
    for (const leg of step.choice.legs) {
      same(animationScene(leg, 0, drawing), scene(leg.from.logical, leg.from.placement, drawing));
      same(animationScene(leg, 1, drawing), scene(leg.to.logical, leg.to.placement, drawing));
      const frozen = scene(leg.from.logical, leg.from.placement, drawing).filter(v => v.group !== leg.action.group);
      if (leg.action.walk.some(s => s.segment === 'bridge')) { tunnel++; assert.equal(leg.from.logical.groups.get(leg.action.group).members.length, 1); }
      for (let i = 0; i <= 80; i++) {
        const frame = animationScene(leg, i / 80, drawing);
        same(frozen, frame.filter(v => v.group !== leg.action.group));
        assert.deepEqual(bodyCollisions(frame, stockDrawing.outlineWidth + .01), [], `${label}, ${step.label}, frame ${i}`);
        for (const vehicle of frame) {
          const units = session.model.stockById[vehicle.id].length;
          const length = units * drawing.unit;
          assert.equal(vehicle.units.length, units);
          assert(Math.abs(measureRail(vehicle.points).length - (length - 2 * Math.min(stockDrawing.bodyInset, length * .43))) < .02);
        }
      }
    }
    session.commit(step.choice);
  }
  assert(session.solved);
  if (label === 'pont') assert(tunnel >= 2);
});
