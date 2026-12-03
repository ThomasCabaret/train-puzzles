import assert from 'node:assert/strict';
import { CrossingSession } from '../../presentation/session.js';
import { buildCrossingSolution } from '../../presentation/solution.js';

/** Replay the demonstration through the same commits and couplings as the UI. */
export function playCrossing(onMove = () => {}) {
  const session = new CrossingSession(), log = [];
  for (const step of buildCrossingSolution()) {
    if (step.type === 'move') {
      onMove(step.choice, session);
      session.commit(step.choice);
      log.push({ vehicle: step.vehicle, label: step.label, actions: step.choice.legs.map(l => l.action) });
    } else {
      session.toggle(step.action);
      log.push({ label: step.label, action: step.action });
    }
  }
  assert(session.solved, 'Les trains doivent repartir avec leur formation et orientation initiales.');
  return { session, log };
}
