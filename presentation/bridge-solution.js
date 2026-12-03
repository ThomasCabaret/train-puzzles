import { BridgeSession } from './session.js';
import { bridgeScenario } from './bridge-scenario.js';
import { buildRefinedSolution } from './refined-solution.js';

export function buildBridgeSolution() {
  return buildRefinedSolution(BridgeSession, bridgeScenario, { vehicles: { L: 'la locomotive', X: 'le wagon bleu', Y: 'le wagon rouge' }, segments: { main: 'la voie principale', left: 'l’arc gauche', right: 'l’arc droit' } });
}
