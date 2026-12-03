import { compileState } from '../model/state.js';
import { stableJSON } from '../model/canonical.js';

/** Forget reachability guards, retaining order, contacts, orientation and paths.
 * This is a coarse projection, not a claim of a minimal/bisimilar quotient.
 */
export function abstractKey(logical) {
  return compileState(logical.model, { ...logical.state, guards: [] }).key;
}

/** The playable refinement keeps the realized pose and names its useful stops.
 * The pose is retained so two merely similar drawings are never conflated.
 */
export function refine(logical, placement, stops = {}) {
  if (!logical.zone.accepts(placement)) throw Error('Raffinement hors de l’état logique.');
  const regions = [...logical.groups.values()].map(g => {
    if (g.path.length !== 1) return { group: g.id, region: 'junction' };
    const step = g.path[0], space = logical.model.segmentById[step.segment].length - g.total;
    const q = step.direction === 1 ? placement[g.id] : space - placement[g.id];
    const stop = (stops[step.segment] || []).find(s => Math.abs(q - (s.anchor === 'start' ? 0 : s.anchor === 'end' ? space : space / 2)) < 1e-7);
    return { group: g.id, segment: step.segment, region: stop?.id || 'contact-or-interior' };
  });
  const coarse = abstractKey(logical);
  return { abstractKey: coarse, regions, key: stableJSON({ coarse, placement }) };
}
