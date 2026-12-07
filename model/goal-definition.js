import { matchingRoutes, segmentEnds } from './network.js';

const fail = message => { throw Error(message); };

export function validateGoal(model, goal) {
  if (!goal || typeof goal !== 'object') fail('Objectif invalide.');
  const knownVehicle = id => { if (!Object.hasOwn(model.stockById, id)) fail('Véhicule d’objectif inconnu.'); };
  const knownSegment = id => { if (!Object.hasOwn(model.segmentById, id)) fail('Segment d’objectif inconnu.'); };
  if (goal.type === 'all') {
    if (!Array.isArray(goal.goals) || !goal.goals.length) fail('Conjonction d’objectifs vide.');
    goal.goals.forEach(g => validateGoal(model, g)); return true;
  }
  if (['onSegment', 'orientation'].includes(goal.type)) {
    knownVehicle(goal.vehicle); knownSegment(goal.segment);
    if (goal.type === 'orientation' && ![1, -1].includes(goal.direction)) fail('Orientation d’objectif invalide.');
    return true;
  }
  if (goal.type === 'coupled') {
    for (const endpoint of [goal.a, goal.b]) {
      if (!endpoint || !['front', 'rear'].includes(endpoint.end)) fail('Extrémité d’objectif invalide.');
      knownVehicle(endpoint.vehicle);
    }
    return true;
  }
  if (['chain', 'formation', 'orderOnSegment', 'orderOnRoute'].includes(goal.type)) {
    if (!Array.isArray(goal.order) || !goal.order.length || new Set(goal.order).size !== goal.order.length) fail('Ordre d’objectif invalide.');
    goal.order.forEach(knownVehicle);
    if (goal.type === 'orderOnRoute') {
      if (!Array.isArray(goal.route) || !goal.route.length ||
          new Set(goal.route.map(step => step?.segment)).size !== goal.route.length) fail('Parcours d’objectif invalide.');
      let previous;
      for (const step of goal.route) {
        if (!step) fail('Parcours d’objectif invalide.');
        const [from, to] = segmentEnds(model, step);
        if (previous && !matchingRoutes(model, previous, from).length) fail('Parcours d’objectif discontinu.');
        previous = to;
      }
      return true;
    }
    if (goal.type !== 'chain') {
      knownSegment(goal.segment);
      if (goal.direction != null && ![1, -1].includes(goal.direction)) fail('Sens de lecture d’objectif invalide.');
      if (goal.type === 'formation' && ![1, -1].includes(goal.direction)) fail('Sens de départ requis.');
    }
    if (goal.engine) knownVehicle(goal.engine);
    return true;
  }
  fail('Prédicat d’objectif inconnu.');
}
