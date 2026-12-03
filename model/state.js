import { solveZone } from './zone.js';
import { segmentEnds, matchingRoutes, admitsVehicle } from './network.js';
import { stableJSON, compare } from './canonical.js';

const fail = message => { throw Error(message); };
const constant = value => ({ constant: value });
const variable = (name, coefficient = 1, offset = 0) => ({ variable: name, coefficient, constant: offset });
const addConstant = (a, value) => ({ ...a, constant: a.constant + value });
const negate = a => ({ ...a, coefficient: -(a.coefficient || 0), constant: -a.constant });
const valueOf = (a, values) => a.constant + (a.variable ? a.coefficient * values[a.variable] : 0);
const endpointKey = e => `${e.vehicle}:${e.end}`;

/**
 * A symbolic state denotes a SET of continuous metric placements.
 * It stores paths, vehicle orientations, couplings, crossing events, track
 * order and gap/contact classes. No numerical vehicle position is stored.
 * This is a conservative representation, not a proven minimal game quotient.
 */
export function compileState(model, input) {
  const state = structuredClone(input);
  if (state.version !== 1 || state.puzzle !== model.definition.id || !Array.isArray(state.groups)) fail('État incompatible avec le réseau.');
  const rejectGeometry = object => {
    if (!object || typeof object !== 'object') return;
    for (const [key, value] of Object.entries(object)) {
      if (['x', 'y', 'svg', 'pixels', 'cells', 'coordinates', 'positions', 'geometry'].includes(key)) fail('Données de placement interdites dans l’état symbolique.');
      rejectGeometry(value);
    }
  };
  rejectGeometry(state);
  for (const forbidden of ['positions', 'cells', 'coordinates', 'values']) if (Object.hasOwn(state, forbidden)) fail('Un état symbolique ne contient pas de placements ponctuels.');
  const constraints = [], groups = new Map(), vehicles = new Map(), blocks = new Map(), passages = new Map();
  const leq = (a, b, strict = false) => {
    constraints.push({ terms: [a.variable && { variable: a.variable, coefficient: a.coefficient }, b.variable && { variable: b.variable, coefficient: -b.coefficient }].filter(Boolean), bound: b.constant - a.constant, strict });
  };
  const equal = (a, b) => { leq(a, b); leq(b, a); };
  const couplings = [];
  for (const group of state.groups) {
    if (typeof group.id !== 'string' || !group.id || groups.has(group.id)) fail('Identifiant de convoi invalide ou dupliqué.');
    if (!Array.isArray(group.members) || !group.members.length || group.members.length > 256 || !Array.isArray(group.path) || !group.path.length || group.path.length > 256) fail('Convoi ou parcours vide/invalide.');
    if ((group.cuts || []).length !== group.path.length - 1) fail('Chaque frontière traversée doit identifier un véhicule ou un attelage.');
    const prefix = [0];
    for (const member of group.members) {
      const vehicle = model.stockById[member.vehicle];
      if (!vehicle || typeof member.forward !== 'boolean' || vehicles.has(member.vehicle)) fail('Véhicule absent, dupliqué ou non orienté.');
      prefix.push(prefix.at(-1) + vehicle.length);
      vehicles.set(member.vehicle, { group: group.id, member: group.members.indexOf(member), segments: [], directions: {} });
    }
    for (let i = 1; i < group.members.length; i++) {
      const a = group.members[i - 1], b = group.members[i];
      const ends = [{ vehicle: a.vehicle, end: a.forward ? 'front' : 'rear' }, { vehicle: b.vehicle, end: b.forward ? 'rear' : 'front' }];
      if (ends.some(e => !model.stockById[e.vehicle][e.end].coupler)) fail('Attelage sur une extrémité dépourvue d’attache.');
      couplings.push(ends);
    }
    const pathLengths = [0];
    for (const step of group.path) {
      segmentEnds(model, step);
      pathLengths.push(pathLengths.at(-1) + model.segmentById[step.segment].length);
    }
    const total = prefix.at(-1), distance = pathLengths.at(-1), q = variable(group.id);
    leq(constant(0), q);
    leq(q, constant(pathLengths[1]), true);
    leq(addConstant(q, total), constant(distance));
    leq(constant(pathLengths.at(-2)), addConstant(q, total), true);
    for (const [which, expression, target] of [['start', q, 0], ['end', addConstant(q, total), distance]]) {
      const mode = group.ends?.[which] || 'any';
      if (mode === 'at-port') equal(expression, constant(target));
      else if (mode === 'inside') which === 'start' ? leq(constant(0), expression, true) : leq(expression, constant(target), true);
      else if (mode !== 'any') fail('Relation d’extrémité inconnue.');
    }
    const ranks = [0];
    for (let i = 0; i < group.path.length - 1; i++) {
      const exit = segmentEnds(model, group.path[i])[1], enter = segmentEnds(model, group.path[i + 1])[0];
      if (!matchingRoutes(model, exit, enter).length) fail('Parcours discontinu ou passage interdit entre branches.');
      const crossing = { group: group.id, index: i, exit, enter };
      passages.set(exit.junction, [...(passages.get(exit.junction) || []), crossing]);
      const cut = group.cuts[i], boundary = constant(pathLengths[i + 1]);
      if (cut.kind === 'body') {
        const k = group.members.findIndex(m => m.vehicle === cut.vehicle);
        if (k < 0) fail('Frontière placée dans un véhicule absent du convoi.');
        leq(addConstant(q, prefix[k]), boundary, true);
        leq(boundary, addConstant(q, prefix[k + 1]), true);
        ranks.push(2 * k + 1);
      } else if (cut.kind === 'coupling') {
        const k = group.members.findIndex(m => m.vehicle === cut.after);
        if (k < 0 || k === group.members.length - 1) fail('Attelage traversant la frontière inconnu.');
        equal(addConstant(q, prefix[k + 1]), boundary);
        ranks.push(2 * (k + 1));
      } else fail('Une frontière doit traverser un corps ou un attelage.');
    }
    ranks.push(2 * group.members.length);
    const prepared = { ...group, prefix, total, distance, pathLengths, ranks };
    groups.set(group.id, prepared);
    for (let i = 0; i < group.path.length; i++) {
      const step = group.path[i], segment = model.segmentById[step.segment];
      let start = i === 0 ? q : constant(0);
      let end = i === group.path.length - 1 ? addConstant(q, total - pathLengths[i]) : constant(segment.length);
      if (step.direction === -1) [start, end] = [addConstant(negate(end), segment.length), addConstant(negate(start), segment.length)];
      const occupants = group.members.filter((member, k) => ranks[i] < 2 * k + 2 && ranks[i + 1] > 2 * k);
      for (const member of occupants) {
        const vehicle = model.stockById[member.vehicle];
        if (!admitsVehicle(segment, vehicle)) fail(`Véhicule ${vehicle.id} interdit sur ${segment.id}.`);
        const position = vehicles.get(member.vehicle);
        position.segments.push(segment.id);
        position.directions[segment.id] = (member.forward ? 1 : -1) * step.direction;
      }
      blocks.set(`${group.id}/${i}`, { group: group.id, step: i, segment: segment.id, start, end, occupants: (step.direction === 1 ? occupants : occupants.toReversed()).map(m => m.vehicle) });
    }
  }
  if (vehicles.size !== model.definition.stock.length) fail('Tous les véhicules doivent apparaître exactement une fois.');

  // A clearance lead can foul points even when no vehicle straddles the node.
  for (const block of blocks.values()) for (const r of model.segmentById[block.segment].reserves || []) {
    const uses = passages.get(r.junction) || [];
    if (!uses.some(u => u.group === block.group && r.ports.includes(u.exit.port) && r.ports.includes(u.enter.port))) {
      uses.push({ group: block.group, exit: { junction: r.junction, port: r.ports[0] }, enter: { junction: r.junction, port: r.ports[1] } });
      passages.set(r.junction, uses);
    }
  }

  // Only occupied junction modes are state. A clear turnout's setting is not
  // strategic when changing it is implicit and free.
  const locks = {}, occupiedResources = new Map();
  for (const node of Object.keys(state.locks || {})) if (!passages.has(node)) fail('Une jonction libre ne doit pas conserver de verrouillage.');
  for (const [node, uses] of passages) {
    const junction = model.junctionById[node];
    let candidates = junction.modes.filter(mode => uses.every(use => mode.routes.some(r => r.ports.includes(use.exit.port) && r.ports.includes(use.enter.port))));
    if (state.locks?.[node]) candidates = candidates.filter(m => m.id === state.locks[node]);
    if (!candidates.length) fail('Passages incompatibles ou verrouillage de jonction incorrect.');
    const assignments = mode => uses.map(use => mode.routes.find(r => r.ports.includes(use.exit.port) && r.ports.includes(use.enter.port)).resource);
    if (candidates.some(m => JSON.stringify(assignments(m)) !== JSON.stringify(assignments(candidates[0])))) fail('Préciser le mode occupé : ses ressources sont ambiguës.');
    const chosen = candidates.toSorted((a, b) => compare(a.id, b.id))[0];
    locks[node] = chosen.id;
    uses.forEach((use, i) => {
      const key = `${node}/${assignments(chosen)[i]}`;
      if (occupiedResources.has(key)) fail('Deux traversées occupent la même ressource de jonction.');
      occupiedResources.set(key, use);
    });
  }

  const tracks = {}, contacts = [];
  for (const key of Object.keys(state.tracks || {})) if (!model.segmentById[key]) fail('Ordre sur un segment inconnu.');
  for (const segment of model.definition.segments) {
    const expected = [...blocks.values()].filter(b => b.segment === segment.id);
    const specified = state.tracks?.[segment.id];
    const order = specified?.order || (expected.length < 2 ? expected.map(b => ({ group: b.group, step: b.step })) : fail('Ordre des convois requis sur une voie partagée.'));
    const ids = order.map(o => `${o.group}/${o.step}`);
    if (new Set(ids).size !== ids.length || ids.length !== expected.length || ids.some(id => !expected.some(b => `${b.group}/${b.step}` === id))) fail('Ordre de voie incomplet ou dupliqué.');
    const separation = specified?.separation || Array.from({ length: Math.max(0, order.length - 1) }, () => 'gap');
    if (separation.length !== Math.max(0, order.length - 1) || separation.some(s => !['gap', 'touch'].includes(s))) fail('Séparations de voie invalides.');
    for (let i = 1; i < ids.length; i++) {
      const a = blocks.get(ids[i - 1]), b = blocks.get(ids[i]);
      if (separation[i - 1] === 'touch') {
        equal(a.end, b.start);
        contacts.push({ segment: segment.id, between: [a.group, b.group] });
      } else leq(a.end, b.start, true);
    }
    tracks[segment.id] = { order, separation };
  }

  const externalEnds = new Map();
  for (const group of groups.values()) {
    for (const [side, member] of [['start', group.members[0]], ['end', group.members.at(-1)]]) {
      const end = side === 'start' ? (member.forward ? 'rear' : 'front') : (member.forward ? 'front' : 'rear');
      const stepIndex = side === 'start' ? 0 : group.path.length - 1;
      const step = group.path[stepIndex], segment = model.segmentById[step.segment];
      const along = side === 'start' ? variable(group.id) : variable(group.id, 1, group.total - group.pathLengths[stepIndex]);
      const local = step.direction === 1 ? along : addConstant(negate(along), segment.length);
      const node = side === 'start' ? segmentEnds(model, step)[0] : segmentEnds(model, step)[1];
      externalEnds.set(endpointKey({ vehicle: member.vehicle, end }), { vehicle: member.vehicle, end, group: group.id, segment: segment.id, local, node, nodeCoordinate: side === 'start' ? (step.direction === 1 ? 0 : segment.length) : (step.direction === 1 ? segment.length : 0) });
    }
  }
  const usedEnds = new Set();
  for (const contact of state.contacts || []) {
    const a = externalEnds.get(endpointKey(contact.a)), b = externalEnds.get(endpointKey(contact.b));
    if (!a || !b || a.group === b.group) fail('Contact externe invalide ou boucle d’attelages non prise en charge.');
    for (const end of [contact.a, contact.b]) {
      const key = endpointKey(end);
      if (usedEnds.has(key)) fail('Une extrémité ne peut toucher deux véhicules.');
      usedEnds.add(key);
    }
    if (a.segment === b.segment) {
      equal(a.local, b.local);
    } else {
      const routes = matchingRoutes(model, a.node, b.node).filter(r => !locks[a.node.junction] || locks[a.node.junction] === r.mode);
      if (a.node.junction !== b.node.junction || !routes.length) fail('Contact entre branches sans passage autorisé.');
      if (routes.every(r => occupiedResources.has(`${a.node.junction}/${r.resource}`))) fail('Contact sur une ressource de jonction déjà occupée.');
      equal(a.local, constant(a.nodeCoordinate)); equal(b.local, constant(b.nodeCoordinate));
    }
    contacts.push({ endpoints: [contact.a, contact.b] });
  }
  for (const guard of state.guards || []) constraints.push(structuredClone(guard));
  const variables = [...groups.keys()].toSorted();
  const zone = solveZone(variables, constraints);
  if (!zone.feasible) fail('Configuration métriquement impossible : longueurs, contacts ou dégagements incompatibles.');

  function canonical() {
    const normal = [...groups.values()].map(group => {
      const forward = {
        members: group.members.map(m => ({ vehicle: m.vehicle, forward: m.forward })),
        path: group.path.map(s => ({ segment: s.segment, direction: s.direction })),
        cuts: (group.cuts || []).map(c => c.kind === 'body' ? { kind: 'body', vehicle: c.vehicle } : { kind: 'coupling', after: c.after }),
        ends: { start: group.ends?.start || 'any', end: group.ends?.end || 'any' }
      };
      const reverse = {
        members: group.members.toReversed().map(m => ({ vehicle: m.vehicle, forward: !m.forward })),
        path: group.path.toReversed().map(s => ({ segment: s.segment, direction: -s.direction })),
        cuts: (group.cuts || []).toReversed().map(cut => cut.kind === 'body' ? { kind: 'body', vehicle: cut.vehicle } : { kind: 'coupling', after: group.members[group.members.findIndex(m => m.vehicle === cut.after) + 1].vehicle }),
        ends: { start: group.ends?.end || 'any', end: group.ends?.start || 'any' }
      };
      const reversed = stableJSON(reverse) < stableJSON(forward);
      return { id: group.members.map(m => m.vehicle).toSorted()[0], original: group.id, reversed, data: reversed ? reverse : forward, transform: { variable: group.id, sign: reversed ? -1 : 1, offset: reversed ? group.distance - group.total : 0 } };
    }).sort((a, b) => compare(a.id, b.id));
    const lookup = new Map(normal.map(g => [g.original, g]));
    const canonicalTracks = Object.keys(tracks).sort().map(segment => ({ segment, order: tracks[segment].order.map(o => ({ group: lookup.get(o.group).id, step: lookup.get(o.group).reversed ? groups.get(o.group).path.length - 1 - o.step : o.step })), separation: tracks[segment].separation }));
    const canonicalContacts = (state.contacts || []).map(c => [c.a, c.b].map(e => ({ vehicle: e.vehicle, end: e.end })).sort((a, b) => compare(endpointKey(a), endpointKey(b)))).sort((a, b) => compare(stableJSON(a), stableJSON(b)));
    return stableJSON({ model: model.signature, groups: normal.map(g => ({ id: g.id, ...g.data })), tracks: canonicalTracks, contacts: canonicalContacts, locks: Object.entries(locks).sort(), zone: zone.canonical(normal.map(g => g.transform)) });
  }

  return {
    model, state, groups, vehicles, blocks, tracks, locks, contacts, couplings, zone,
    key: canonical(),
    poweredGroups: [...groups.values()].filter(g => g.members.some(m => model.stockById[m.vehicle].powered)).map(g => g.id),
    witness: () => zone.witness(),
    interval(group, step, values) {
      const block = blocks.get(`${group}/${step}`);
      if (!block) fail('Occupation inconnue.');
      return { segment: block.segment, from: valueOf(block.start, values), to: valueOf(block.end, values) };
    }
  };
}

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
  if (['chain', 'formation', 'orderOnSegment'].includes(goal.type)) {
    if (!Array.isArray(goal.order) || !goal.order.length || new Set(goal.order).size !== goal.order.length) fail('Ordre d’objectif invalide.');
    goal.order.forEach(knownVehicle);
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

export function evaluateGoal(compiled, goal) {
  validateGoal(compiled.model, goal);
  const { groups, vehicles, tracks, blocks, couplings, model } = compiled;
  if (goal.type === 'all') return goal.goals.every(g => evaluateGoal(compiled, g));
  if (goal.type === 'onSegment') return vehicles.has(goal.vehicle) && vehicles.get(goal.vehicle).segments.every(s => s === goal.segment);
  if (goal.type === 'orientation') return evaluateGoal(compiled, { type: 'onSegment', vehicle: goal.vehicle, segment: goal.segment }) && vehicles.get(goal.vehicle).directions[goal.segment] === goal.direction;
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
    return JSON.stringify(actual) === JSON.stringify(goal.order) && goal.order.every(vehicle => evaluateGoal(compiled, { type: 'onSegment', vehicle, segment: goal.segment }));
  }
  if (goal.type === 'formation') {
    const track = tracks[goal.segment];
    if (!track) return false;
    const order = track.order.flatMap(o => blocks.get(`${o.group}/${o.step}`).occupants);
    // Formation order is nose-to-tail; direction is the departure heading.
    const actual = goal.direction === 1 ? order.toReversed() : order;
    if (JSON.stringify(actual) !== JSON.stringify(goal.order)) return false;
    if (!goal.order.every(vehicle => evaluateGoal(compiled, { type: 'onSegment', vehicle, segment: goal.segment }))) return false;
    const component = vehicles.get(goal.order[0])?.group;
    if (!goal.order.every(vehicle => vehicles.get(vehicle)?.group === component)) return false;
    if (goal.engine) {
      if (!model.stockById[goal.engine]?.powered || goal.order[0] !== goal.engine || !evaluateGoal(compiled, { type: 'orientation', vehicle: goal.engine, segment: goal.segment, direction: goal.direction })) return false;
      if (groups.get(component).members.length !== goal.order.length) return false;
    }
    return true;
  }
  fail('Prédicat d’objectif inconnu.');
}
