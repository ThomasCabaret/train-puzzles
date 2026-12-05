import { validateGoal } from './goal-definition.js';

const endpointKey = endpoint => `${endpoint.vehicle}:${endpoint.end}`;

// Used by the standalone solver for historical, non-discretized states.
export function evaluateAbstractGoal(compiled, goal) {
  validateGoal(compiled.model, goal);
  const { groups, vehicles, tracks, blocks, couplings, model } = compiled;
  if (goal.type === 'all') return goal.goals.every(g => evaluateAbstractGoal(compiled, g));
  if (goal.type === 'onSegment') return vehicles.has(goal.vehicle) && vehicles.get(goal.vehicle).segments.every(s => s === goal.segment);
  if (goal.type === 'orientation') return evaluateAbstractGoal(compiled, { type: 'onSegment', vehicle: goal.vehicle, segment: goal.segment }) && vehicles.get(goal.vehicle).directions[goal.segment] === goal.direction;
  if (goal.type === 'coupled') return couplings.some(pair => [pair, pair.toReversed()].some(p => endpointKey(p[0]) === endpointKey(goal.a) && endpointKey(p[1]) === endpointKey(goal.b)));
  if (goal.type === 'chain') {
    const group = groups.get(vehicles.get(goal.order[0])?.group);
    if (!group || group.members.length !== goal.order.length) return false;
    const ids = group.members.map(m => m.vehicle);
    const straight = JSON.stringify(ids) === JSON.stringify(goal.order);
    const reversed = JSON.stringify(ids.toReversed()) === JSON.stringify(goal.order);
    if (!straight && !reversed) return false;
    if (!goal.engine) return true;
    if (goal.order[0] !== goal.engine || !model.stockById[goal.engine]?.powered) return false;
    return straight ? !group.members[0].forward : group.members.at(-1).forward;
  }
  if (goal.type === 'orderOnSegment') {
    const track = tracks[goal.segment];
    if (!track) return false;
    const order = track.order.flatMap(o => blocks.get(`${o.group}/${o.step}`).occupants);
    const actual = goal.direction === -1 ? order.toReversed() : order;
    return JSON.stringify(actual) === JSON.stringify(goal.order) && goal.order.every(vehicle => evaluateAbstractGoal(compiled, { type: 'onSegment', vehicle, segment: goal.segment }));
  }
  if (goal.type === 'formation') {
    const track = tracks[goal.segment];
    if (!track) return false;
    const order = track.order.flatMap(o => blocks.get(`${o.group}/${o.step}`).occupants);
    // Formation order is nose-to-tail; direction is the departure heading.
    const actual = goal.direction === 1 ? order.toReversed() : order;
    if (JSON.stringify(actual) !== JSON.stringify(goal.order)) return false;
    if (!goal.order.every(vehicle => evaluateAbstractGoal(compiled, { type: 'onSegment', vehicle, segment: goal.segment }))) return false;
    const component = vehicles.get(goal.order[0])?.group;
    if (!goal.order.every(vehicle => vehicles.get(vehicle)?.group === component)) return false;
    if (goal.engine) {
      if (!model.stockById[goal.engine]?.powered || goal.order[0] !== goal.engine || !evaluateAbstractGoal(compiled, { type: 'orientation', vehicle: goal.engine, segment: goal.segment, direction: goal.direction })) return false;
      if (groups.get(component).members.length !== goal.order.length) return false;
    }
    return true;
  }
  throw Error('Prédicat d’objectif inconnu.');
}
