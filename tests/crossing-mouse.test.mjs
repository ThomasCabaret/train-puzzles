import test from 'node:test';
import assert from 'node:assert/strict';
import { CrossingSession, crossing } from '../presentation/session.js';
import { scene, animationScene } from '../presentation/scene.js';
import { group, member } from '../model/examples.js';
import { compileState } from '../model/state.js';
import { playCrossing } from './helpers/play-crossing.mjs';

const close = (a, b) => assert(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`);
function sameGeometry(a, b) {
  for (const x of a) {
    const y = b.find(v => v.id === x.id); assert(y);
    for (const point of ['center', 'front', 'rear']) for (const axis of ['x', 'y']) close(x[point][axis], y[point][axis]);
  }
}

test('Capacité sourcée : locomotive + wagon tiennent, deux wagons ne tiennent pas', () => {
  const s = new CrossingSession(), model = s.model;
  const initial = { version: 1, puzzle: crossing.id, groups: [group('parked', [member('LA'), member('A1')], 'siding'), group('left', [member('A2')], 'west'), group('right', [member('LB'), member('B1'), member('B2')], 'east')] };
  assert(compileState(model, initial));
  initial.groups[0].members = [member('A2'), member('A1')]; initial.groups[1].members = [member('LA')];
  assert.throws(() => compileState(model, initial), /métriquement impossible/);
});

test('Un attelage cliquable se détache et se rattache sans modifier aucune pose', () => {
  const s = new CrossingSession(), before = scene(s.logical, s.placement);
  s.toggle({ type: 'split', group: 'trainA', at: 2 });
  sameGeometry(before, scene(s.logical, s.placement));
  assert.equal(s.plan('A1').choices.length, 0);
  const result = s.couplings.find(r => r.state.couplings.some(p => p.some(e => e.vehicle === 'A1') && p.some(e => e.vehicle === 'LA')));
  assert(result); s.toggle(result.action); sameGeometry(before, scene(s.logical, s.placement));
  s.undo(); assert.equal(s.logical.groups.size, 3);
  const restored = new CrossingSession(s.serialize()); sameGeometry(scene(s.logical, s.placement), scene(restored.logical, restored.placement));
});

test('Fantôme du garage : aller à droite puis reculer dans le garage, sans déplacer les wagons détachés', () => {
  const s = new CrossingSession(); s.toggle({ type: 'split', group: 'trainA', at: 2 });
  const before = scene(s.logical, s.placement), choices = s.plan('LA').choices;
  const garage = choices.find(c => c.segment === 'siding'); assert(garage);
  assert.equal(garage.legs.length, 2);
  assert(garage.legs[0].action.walk.some(p => p.segment === 'east'));
  assert(garage.legs[1].action.walk.some(p => p.segment === 'siding'));
  for (const leg of garage.legs) for (const t of [0, .25, .5, .75, 1]) {
    const frame = animationScene(leg, t);
    sameGeometry(before.filter(v => v.id !== 'LA'), frame.filter(v => v.id !== 'LA'));
  }
  s.commit(garage); assert.deepEqual(s.logical.vehicles.get('LA').segments, ['siding']);
  assert.throws(() => s.commit(garage), /expiré/);
  s.undo(); sameGeometry(before, scene(s.logical, s.placement));
});

test('Partie complète du croisement via les destinations et attelages de l’interface', { timeout: 60000 }, () => {
  let legs = 0;
  const result = playCrossing(choice => {
    for (const leg of choice.legs) {
      sameGeometry(animationScene(leg, 0), scene(leg.from.logical, leg.from.placement));
      sameGeometry(animationScene(leg, 1), scene(leg.to.logical, leg.to.placement));
      for (const t of [.1, .5, .9]) {
        const frozen = scene(leg.from.logical, leg.from.placement).filter(v => v.group !== leg.action.group);
        sameGeometry(frozen, animationScene(leg, t).filter(v => v.group !== leg.action.group));
      }
      legs++;
    }
  });
  assert(result.session.solved); assert(legs > 10);
});
