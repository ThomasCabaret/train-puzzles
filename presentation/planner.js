import { moves, couplingTransitions } from '../model/transitions.js';
import { solveZone } from '../model/zone.js';
import { zoneIncluded } from '../model/search.js';
import { condition, pickValue, realize } from './placement.js';

/** Local reachability, not a whole-puzzle solver: preserve every attachment and
 * move just the selected motorized connected component. Reversals and free
 * points are automatic. A loose wagon must first be coupled via its visible dot.
 */
export function destinations(logical, placement, id, options = {}) {
  if (!logical.poweredGroups.includes(id)) return { choices: [], expanded: 0, limited: false };
  const start = condition(logical, placement), queue = [{ state: start, parent: null, transition: null, depth: 0 }];
  const seen = new Map(), choices = new Map(); let expanded = 0;
  const accept = state => {
    const key = JSON.parse(state.key), zone = JSON.parse(key.zone); delete key.zone;
    const shape = JSON.stringify(key), previous = seen.get(shape) || [];
    if (previous.some(z => zoneIncluded(zone, z))) return false;
    seen.set(shape, [...previous.filter(z => !zoneIncluded(z, zone)), zone]); return true;
  };
  accept(start);
  const offer = (node, zone, kind, contact, stop) => {
    const g = node.state.groups.get(id);
    const space = g.path.length === 1 ? node.state.model.segmentById[g.path[0].segment].length - g.total : undefined;
    const position = stop?.anchor === 'start' ? 0 : stop?.anchor === 'end' ? space : space / 2;
    const bounds = zone.bounds(id);
    const preferred = stop?.fraction != null ? bounds.lower + stop.fraction * (bounds.upper - bounds.lower) : space == null ? undefined : g.path[0].direction === -1 ? space - position : position;
    const target = { ...placement, [id]: pickValue(zone.bounds(id), preferred) };
    if (!zone.accepts(target)) throw Error('Destination extérieure à la zone atteignable.');
    const steps = []; for (let n = node; n.parent; n = n.parent) steps.unshift(n.transition);
    if (!steps.length) return;
    const legs = realize(start, steps, target);
    const same = g.path.length === logical.groups.get(id).path.length && node.state.key === start.key && target[id] === placement[id];
    if (same) return;
    // Canonical state + chosen metric value is a presentation destination.
    const fingerprint = condition(node.state, target).key;
    const existing = choices.get(fingerprint);
    if (existing && existing.legs.length <= legs.length) {
      if (kind === 'contact') { existing.kind = kind; existing.contact = contact; }
      return;
    }
    choices.set(fingerprint, { logical: node.state, placement: target, legs, kind, contact, stop, segment: g.path.length === 1 ? g.path[0].segment : null, group: id, startKey: start.key });
  };
  for (let i = 0; i < queue.length; i++) {
    if (expanded >= (options.maxStates ?? 350)) return { choices: [...choices.values()], expanded, limited: true };
    const node = queue[i], g = node.state.groups.get(id); expanded++;
    if (node.parent) {
      if (g.path.length === 1) for (const stop of options.stops?.[g.path[0].segment] || [undefined]) offer(node, node.state.zone, 'park', undefined, stop);
      if (g.cuts.some(c => c.kind === 'coupling')) offer(node, node.state.zone, 'junction');
      if (options.partialStops && g.path.length > 1 && g.cuts.every(c => c.kind === 'body')) {
        const fractions = g.members.length > 1 ? [.25, .5, .75] : [.5];
        fractions.forEach((fraction, i) => offer(node, node.state.zone, 'partial', undefined, { id: `partial-${i}`, label: `position intermédiaire ${i + 1}`, fraction }));
      }
      for (const coupled of couplingTransitions(node.state)) {
        if (![coupled.action.a.group, coupled.action.b.group].includes(id)) continue;
        const zone = solveZone(node.state.zone.variables, [...node.state.zone.constraints(), ...coupled.relation.contact]);
        if (zone.feasible) offer(node, zone, 'contact', coupled.action);
      }
    }
    for (const direction of [1, -1]) for (const transition of moves(node.state, id, direction)) {
      if (accept(transition.state)) queue.push({ state: transition.state, parent: node, transition, depth: node.depth + 1 });
    }
  }
  return { choices: [...choices.values()], expanded, limited: false };
}
