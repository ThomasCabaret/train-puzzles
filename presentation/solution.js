import { CrossingSession } from './session.js';
import { condition } from './placement.js';
import { couplingTransitions } from '../model/transitions.js';

const require = (value, message) => { if (!value) throw Error(message); };
const name = id => id === 'LA' ? 'la locomotive A' : id === 'LB' ? 'la locomotive B' : `le wagon ${id}`;
const segmentName = { west: 'la voie de gauche', east: 'la voie de droite', siding: 'le petit garage' };

/** Prepare this crossing's demonstration using legal local plans and couplings.
 * It supplies actions and animations, never a sequence of injected board poses.
 * The same strategy is replayed by the regression suite.
 */
export function buildCrossingSolution() {
  const session = new CrossingSession(), steps = [];
  const groupOf = (state, vehicle) => state.groups.get(state.vehicles.get(vehicle).group);
  const wholly = (state, vehicle, segment) => state.vehicles.get(vehicle).segments.every(s => s === segment);
  const pair = (r, a, b) => r.state.couplings.some(p => p.some(e => e.vehicle === a) && p.some(e => e.vehicle === b));
  const available = (snapshot, a, b) => [...couplingTransitions(condition(snapshot.logical, snapshot.placement))].find(r => pair(r, a, b));
  function go(vehicle, predicate, label) {
    if (predicate(session)) return;
    const planned = session.plan(vehicle);
    const choice = planned.choices.filter(predicate).sort((a, b) => a.legs.length - b.legs.length)[0];
    require(choice, `${label} : aucune destination disponible.`);
    steps.push({ type: 'move', vehicle, label, choice }); session.commit(choice);
  }
  const park = (vehicle, segment) => go(vehicle, s => groupOf(s.logical, vehicle).path.length === 1 && wholly(s.logical, vehicle, segment), `Amener ${name(vehicle)} sur ${segmentName[segment]}.`);
  const contact = (vehicle, a, b) => go(vehicle, s => Boolean(available(s, a, b)), `Mettre ${name(a)} et ${name(b)} au contact.`);
  function join(a, b) {
    const result = available(session, a, b);
    require(result, `Attelage ${a} / ${b} indisponible.`);
    steps.push({ type: 'coupling', vehicle: a, label: `Atteler ${name(a)} et ${name(b)}.`, action: result.action });
    session.toggle(result.action);
  }
  function cut(a, b) {
    const g = groupOf(session.logical, a), ids = g.members.map(m => m.vehicle), i = ids.indexOf(a), j = ids.indexOf(b);
    require(i >= 0 && j >= 0 && Math.abs(i - j) === 1, `Dételage ${a} / ${b} indisponible.`);
    const action = { type: 'split', group: g.id, at: Math.max(i, j) };
    steps.push({ type: 'coupling', vehicle: a, label: `Dételer ${name(a)} et ${name(b)}.`, action }); session.toggle(action);
  }
  function boundary(vehicle, a, b, aSegment, bSegment) {
    go(vehicle, s => {
      const g = groupOf(s.logical, vehicle);
      const onSide = (v, side) => s.logical.vehicles.get(v).segments.every(segment => side === 'siding' && bSegment !== 'lead' ? ['lead', 'siding'].includes(segment) : segment === side);
      return onSide(a, aSegment) && onSide(b, bSegment) && g.cuts.some(c => {
        if (c.kind !== 'coupling') return false;
        const k = g.members.findIndex(m => m.vehicle === c.after);
        return [a, b].includes(c.after) && [a, b].includes(g.members[k + 1].vehicle);
      });
    }, `Placer la liaison ${a.replace(/^L/, '')} / ${b.replace(/^L/, '')} ${bSegment === 'lead' ? 'au repère du garage' : 'à l’aiguillage'}.`);
  }

  contact('LB', 'LA', 'LB'); join('LA', 'LB');
  boundary('LA', 'A1', 'LA', 'west', 'east'); cut('A1', 'LA');
  boundary('LA', 'LA', 'LB', 'siding', 'east'); cut('LA', 'LB'); park('LA', 'siding');
  contact('LB', 'A1', 'LB'); join('A1', 'LB'); park('LB', 'west');
  park('LA', 'east');
  boundary('LB', 'A1', 'LB', 'west', 'east'); cut('A1', 'LB');
  boundary('LB', 'B1', 'B2', 'siding', 'east');
  contact('LA', 'LA', 'B2'); join('LA', 'B2'); cut('B1', 'B2'); park('LB', 'siding');
  contact('LA', 'B2', 'A1'); join('B2', 'A1'); park('LA', 'east');
  contact('LB', 'B1', 'A2'); join('B1', 'A2'); park('LA', 'east');
  boundary('LA', 'A1', 'B2', 'west', 'east'); cut('A1', 'B2'); park('LB', 'west');
  boundary('LA', 'B2', 'LA', 'siding', 'lead'); cut('B2', 'LA'); park('LA', 'east');
  contact('LA', 'LA', 'A1'); join('LA', 'A1'); cut('B1', 'A2'); park('LA', 'east');
  contact('LA', 'A2', 'B2'); join('A2', 'B2'); park('LA', 'east');
  contact('LA', 'B2', 'B1'); join('B2', 'B1'); cut('B2', 'A2'); park('LA', 'east');
  require(session.solved, 'La démonstration ne satisfait pas les objectifs du croisement.');
  return steps;
}
