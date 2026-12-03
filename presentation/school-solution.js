import { SchoolYSession, SchoolTriangleSession } from './session.js';
import { schoolScenarios } from './school-scenarios.js';
import { buildRefinedSolution } from './refined-solution.js';

export function buildSchoolSolution(second = false) {
  const Session = second ? SchoolTriangleSession : SchoolYSession;
  const finish = session => {
    const choice = session.plan('L').choices.find(c => c.segment === 'base' && c.stop?.id === 'start' && Math.abs(c.placement[c.group] - 2) < 1e-7);
    if (!choice) return null;
    session.commit(choice);
    return session.solved ? [{ type: 'move', vehicle: 'L', choice, label: 'Ramener la locomotive seule au repère de départ.' }] : null;
  };
  return buildRefinedSolution(Session, schoolScenarios[second ? 'school-triangle' : 'school-y'], {
    vehicles: { L: 'la locomotive', X: 'le wagon vert', Y: 'le wagon violet' },
    segments: { west: 'le tiroir gauche', east: 'le tiroir droit', north: 'le garage supérieur', base: 'la voie principale', left: 'le bras gauche', right: 'le bras droit' }
  }, finish);
}
