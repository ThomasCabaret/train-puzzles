import assert from 'node:assert/strict';
import { CrossingSession } from '../../presentation/session.js';
import { condition } from '../../presentation/placement.js';
import { couplingTransitions } from '../../model/transitions.js';

/** A regression playthrough via the SAME local destinations and coupling dots
 * as the UI. No cell engine, old saved solution or direct placement changes.
 * This is a test strategy, not an automatic whole-puzzle solver.
 */
export function playCrossing(onMove = () => {}) {
  const session = new CrossingSession(), log = [];
  const groupOf = (state, vehicle) => state.groups.get(state.vehicles.get(vehicle).group);
  const wholly = (state, vehicle, segment) => state.vehicles.get(vehicle).segments.every(s => s === segment);
  const pair = (r, a, b) => r.state.couplings.some(p => p.some(e => e.vehicle === a) && p.some(e => e.vehicle === b));
  const available = (snapshot, a, b) => [...couplingTransitions(condition(snapshot.logical, snapshot.placement))].find(r => pair(r, a, b));
  function go(vehicle, predicate, label) {
    if (predicate(session)) return;
    const planned = session.plan(vehicle);
    const choice = planned.choices.filter(predicate).sort((a, b) => a.legs.length - b.legs.length)[0];
    assert(choice, `${label} : aucune destination (${planned.choices.length} proposées, limite ${planned.limited})`);
    onMove(choice, session);
    log.push({ vehicle, label, actions: choice.legs.map(l => l.action) });
    session.commit(choice);
  }
  const park = (vehicle, segment) => go(vehicle, s => groupOf(s.logical, vehicle).path.length === 1 && wholly(s.logical, vehicle, segment), `Garer ${vehicle} sur ${segment}`);
  const contact = (vehicle, a, b) => go(vehicle, s => Boolean(available(s, a, b)), `Contacter ${a} / ${b}`);
  function join(a, b) {
    const result = available(session, a, b);
    assert(result, `Attelage ${a} / ${b} indisponible`); session.toggle(result.action);
    log.push({ label: `Atteler ${a}/${b}`, action: result.action });
  }
  function cut(a, b) {
    const g = groupOf(session.logical, a), ids = g.members.map(m => m.vehicle), i = ids.indexOf(a), j = ids.indexOf(b);
    assert.equal(Math.abs(i - j), 1); const action = { type: 'split', group: g.id, at: Math.max(i, j) };
    session.toggle(action); log.push({ label: `Dételer ${a}/${b}`, action });
  }
  function boundary(vehicle, a, b, aSegment, bSegment) {
    go(vehicle, s => {
      const g = groupOf(s.logical, vehicle);
      return wholly(s.logical, a, aSegment) && wholly(s.logical, b, bSegment) && g.cuts.some(c => {
        if (c.kind !== 'coupling') return false;
        const k = g.members.findIndex(m => m.vehicle === c.after);
        return [a, b].includes(c.after) && [a, b].includes(g.members[k + 1].vehicle);
      });
    }, `Attelage ${a}/${b} à la jonction ${aSegment}/${bSegment}`);
  }

  contact('LB', 'LA', 'LB'); join('LA', 'LB');
  boundary('LA', 'A1', 'LA', 'west', 'east'); cut('A1', 'LA');
  boundary('LA', 'LA', 'LB', 'siding', 'east'); cut('LA', 'LB');
  contact('LB', 'A1', 'LB'); join('A1', 'LB'); park('LB', 'west');
  park('LA', 'east');
  boundary('LB', 'A1', 'LB', 'west', 'east'); cut('A1', 'LB');
  boundary('LB', 'B1', 'B2', 'siding', 'east');
  contact('LA', 'LA', 'B2'); join('LA', 'B2'); cut('B1', 'B2');
  contact('LA', 'B2', 'A1'); join('B2', 'A1'); park('LA', 'east');
  contact('LB', 'B1', 'A2'); join('B1', 'A2'); park('LA', 'east');
  boundary('LA', 'A1', 'B2', 'west', 'east'); cut('A1', 'B2'); park('LB', 'west');
  boundary('LA', 'B2', 'LA', 'siding', 'east'); cut('B2', 'LA'); park('LA', 'east');
  contact('LA', 'LA', 'A1'); join('LA', 'A1'); cut('B1', 'A2'); park('LA', 'east');
  contact('LA', 'A2', 'B2'); join('A2', 'B2'); park('LA', 'east');
  contact('LA', 'B2', 'B1'); join('B2', 'B1'); cut('B2', 'A2'); park('LA', 'east');
  assert(session.solved, 'Les trains doivent repartir avec leur formation et orientation initiales.');
  return { session, log };
}
