import { compileState } from './state.js';
import { solveZone, mapZone } from './zone.js';
import { segmentEnds, matchingRoutes, admitsVehicle } from './network.js';
import { stableJSON } from './canonical.js';

const term = (variable, coefficient = 1) => ({ variable, coefficient });
const expr = (variable, coefficient = 1, constant = 0) => ({ variable, coefficient, constant });
const scalar = constant => ({ constant });
const minus = a => ({ ...a, coefficient: -(a.coefficient || 0), constant: -a.constant });
const plus = (a, c) => ({ ...a, constant: a.constant + c });
const inequality = (a, b, strict = false) => ({ terms: [a.variable && term(a.variable, a.coefficient), b.variable && term(b.variable, -b.coefficient)].filter(Boolean), bound: b.constant - a.constant, strict });
const equality = (a, b) => [inequality(a, b), inequality(b, a)];
const simpleGroup = g => ({ id: g.id, members: structuredClone(g.members), path: structuredClone(g.path), cuts: structuredClone(g.cuts || []) });
const identity = g => ({ name: g.id, from: g.id, sign: 1, offset: 0 });
const groupId = members => `g:${members.map(m => m.vehicle).sort()[0]}`;

export function reverseGroup(group) {
  return { id: group.id, members: group.members.toReversed().map(m => ({ vehicle: m.vehicle, forward: !m.forward })), path: group.path.toReversed().map(s => ({ segment: s.segment, direction: -s.direction })), cuts: (group.cuts || []).toReversed().map(c => c.kind === 'body' ? { ...c } : { kind: 'coupling', after: group.members[group.members.findIndex(m => m.vehicle === c.after) + 1].vehicle }) };
}

/** Algebraic occupied intervals, not a sampled graphical placement. */
function footprints(model, groups) {
  const output = [];
  for (const g of groups) {
    const total = g.members.reduce((n, m) => n + model.stockById[m.vehicle].length, 0);
    let prefix = 0;
    for (let i = 0; i < g.path.length; i++) {
      const step = g.path[i], length = model.segmentById[step.segment].length;
      let start = i === 0 ? expr(g.id) : scalar(0), end = i === g.path.length - 1 ? expr(g.id, 1, total - prefix) : scalar(length);
      if (step.direction === -1) [start, end] = [plus(minus(end), length), plus(minus(start), length)];
      output.push({ group: g.id, step: i, segment: step.segment, start, end }); prefix += length;
    }
  }
  return output;
}

function inferTracks(model, groups, zone) {
  const tracks = {};
  const blocks = footprints(model, groups);
  for (const edge of model.definition.segments) {
    const list = blocks.filter(b => b.segment === edge.id);
    list.sort((a, b) => {
      if (zone.entails(inequality(a.end, b.start))) return -1;
      if (zone.entails(inequality(b.end, a.start))) return 1;
      throw Error('Ordre indéterminé après transformation.');
    });
    const separation = [];
    for (let i = 1; i < list.length; i++) {
      if (zone.entails(inequality(list[i].start, list[i - 1].end))) separation.push('touch');
      else if (zone.entails(inequality(list[i - 1].end, list[i].start, true))) separation.push('gap');
      else throw Error('Contact indéterminé après transformation.');
    }
    tracks[edge.id] = { order: list.map(b => ({ group: b.group, step: b.step })), separation };
  }
  return tracks;
}

function assemble(source, groups, zone, tracks) {
  if (!zone.feasible) return null;
  try {
    return compileState(source.model, { version: 1, puzzle: source.state.puzzle, groups, tracks: tracks || inferTracks(source.model, groups, zone), guards: zone.constraints() });
  } catch (error) {
    if (/métriquement impossible|interdit sur|même ressource|incompatibles/.test(error.message)) return null;
    throw error;
  }
}

export function split(source, id, at) {
  const g = source.groups.get(id);
  if (!g || !Number.isInteger(at) || at < 1 || at >= g.members.length) return null;
  const pieces = [[0, at], [at, g.members.length]].map(([start, end]) => {
    const first = g.path.findIndex((_, i) => g.ranks[i + 1] > 2 * start);
    let last = g.path.length - 1;
    while (g.ranks[last] >= 2 * end) last--;
    const members = g.members.slice(start, end);
    return { group: { id: groupId(members), members, path: g.path.slice(first, last + 1), cuts: g.cuts.slice(first, last) }, mapping: { name: groupId(members), from: id, sign: 1, offset: g.prefix[start] - g.pathLengths[first] } };
  });
  const others = [...source.groups.values()].filter(x => x.id !== id).map(simpleGroup);
  const zone = mapZone(source.zone, [...others.map(identity), ...pieces.map(p => p.mapping)]);
  const result = assemble(source, [...others, ...pieces.map(p => p.group)], zone);
  return result && { state: result, action: { type: 'split', group: id, at }, relation: { mapping: [...others.map(identity), ...pieces.map(p => p.mapping)] } };
}

function ends(source) {
  const list = [];
  for (const g of source.groups.values()) for (const side of ['start', 'end']) {
    const member = side === 'start' ? g.members[0] : g.members.at(-1), step = side === 'start' ? g.path[0] : g.path.at(-1);
    const end = side === 'start' ? (member.forward ? 'rear' : 'front') : (member.forward ? 'front' : 'rear');
    const length = source.model.segmentById[step.segment].length;
    let position = side === 'start' ? expr(g.id) : expr(g.id, 1, g.total - g.pathLengths.at(-2));
    if (step.direction === -1) position = plus(minus(position), length);
    const node = segmentEnds(source.model, step)[side === 'start' ? 0 : 1];
    const boundary = side === 'start' ? (step.direction === 1 ? 0 : length) : (step.direction === 1 ? length : 0);
    list.push({ group: g.id, side, vehicle: member.vehicle, end, segment: step.segment, position, node, boundary });
  }
  return list;
}

export function couple(source, aId, aSide, bId, bSide) {
  if (aId === bId) return null;
  const descriptors = ends(source), a = descriptors.find(e => e.group === aId && e.side === aSide), b = descriptors.find(e => e.group === bId && e.side === bSide);
  if (!a || !b || !source.model.stockById[a.vehicle][a.end].coupler || !source.model.stockById[b.vehicle][b.end].coupler) return null;
  const aOriginal = source.groups.get(aId), bOriginal = source.groups.get(bId);
  const aReverse = aSide === 'start', bReverse = bSide === 'end';
  const ga = aReverse ? reverseGroup(aOriginal) : simpleGroup(aOriginal), gb = bReverse ? reverseGroup(bOriginal) : simpleGroup(bOriginal);
  let constraints;
  if (a.segment === b.segment) {
    if (ga.path.at(-1).direction !== gb.path[0].direction) return null;
    constraints = equality(a.position, b.position);
  } else {
    if (!matchingRoutes(source.model, a.node, b.node).length) return null;
    constraints = [...equality(a.position, scalar(a.boundary)), ...equality(b.position, scalar(b.boundary))];
  }
  const contactZone = solveZone(source.zone.variables, [...source.zone.constraints(), ...constraints]);
  if (!contactZone.feasible) return null;
  const same = a.segment === b.segment;
  const members = [...ga.members, ...gb.members], id = groupId(members);
  const merged = { id, members, path: [...ga.path, ...gb.path.slice(same ? 1 : 0)], cuts: [...ga.cuts, ...(same ? [] : [{ kind: 'coupling', after: ga.members.at(-1).vehicle }]), ...gb.cuts] };
  const others = [...source.groups.values()].filter(g => ![aId, bId].includes(g.id)).map(simpleGroup);
  const mapping = [...others.map(identity), { name: id, from: aId, sign: aReverse ? -1 : 1, offset: aReverse ? aOriginal.distance - aOriginal.total : 0 }];
  const result = assemble(source, [...others, merged], mapZone(contactZone, mapping));
  return result && { state: result, action: { type: 'couple', a: { group: aId, side: aSide }, b: { group: bId, side: bSide } }, relation: { contact: constraints, mapping } };
}

function nextSteps(model, path) {
  const exit = segmentEnds(model, path.at(-1))[1], junction = model.junctionById[exit.junction];
  const ports = new Set(junction.modes.flatMap(m => m.routes.filter(r => r.ports.includes(exit.port)).flatMap(r => r.ports.filter(p => p !== exit.port))));
  const result = [];
  for (const segment of model.definition.segments) for (const direction of [1, -1]) {
    const entry = segmentEnds(model, { segment: segment.id, direction })[0];
    if (entry.junction === exit.junction && ports.has(entry.port)) result.push({ segment: segment.id, direction });
  }
  return result;
}

/** Check whole swept walks, including repeated points and passive reservations. */
function walkAllowed(source, actor, path) {
  const { model } = source, g = source.groups.get(actor);
  const perNode = new Map(); let distance = 0;
  for (let i = 0; i < path.length - 1; i++) {
    distance += model.segmentById[path[i].segment].length;
    const exit = segmentEnds(model, path[i])[1], enter = segmentEnds(model, path[i + 1])[0];
    if (!matchingRoutes(model, exit, enter).length) return false;
    const uses = perNode.get(exit.junction) || [];
    uses.push({ exit, enter, distance, old: i < g.path.length - 1 }); perNode.set(exit.junction, uses);
  }
  for (const [node, uses] of perNode) {
    const stationary = [...source.groups.values()].filter(x => x.id !== actor).flatMap(x => x.path.slice(0, -1).map((_, i) => ({ exit: segmentEnds(model, x.path[i])[1], enter: segmentEnds(model, x.path[i + 1])[0] }))).filter(u => u.exit.junction === node);
    for (const block of source.blocks.values()) if (block.group !== actor) for (const r of model.segmentById[block.segment].reserves || []) if (r.junction === node) stationary.push({ exit: { junction: node, port: r.ports[0] }, enter: { junction: node, port: r.ports[1] } });
    let clusters = [], cluster = [];
    for (const use of uses) {
      if (cluster.length && use.distance - cluster.at(-1).distance >= g.total) { clusters.push(cluster); cluster = []; }
      cluster.push(use);
    }
    if (cluster.length) clusters.push(cluster);
    for (const clusterUses of clusters) {
      const modes = model.junctionById[node].modes.filter(mode => {
        if ((stationary.length || clusterUses.some(u => u.old)) && mode.id !== source.locks[node]) return false;
        const routeFor = u => mode.routes.find(r => r.ports.includes(u.exit.port) && r.ports.includes(u.enter.port));
        if (![...stationary, ...clusterUses].every(routeFor)) return false;
        for (const u of clusterUses) {
          if (stationary.some(s => routeFor(s).resource === routeFor(u).resource)) return false;
          if (clusterUses.some(v => v !== u && Math.abs(u.distance - v.distance) < g.total && routeFor(u).resource === routeFor(v).resource)) return false;
        }
        return true;
      });
      if (!modes.length) return false;
    }
  }
  return true;
}

function cutsFor(model, members, path, q) {
  const vehicleEnds = [0]; for (const m of members) vehicleEnds.push(vehicleEnds.at(-1) + model.stockById[m.vehicle].length);
  const cuts = []; let distance = 0;
  for (const step of path.slice(0, -1)) {
    distance += model.segmentById[step.segment].length;
    const relative = distance - q, joint = vehicleEnds.indexOf(relative);
    if (joint > 0 && joint < members.length) cuts.push({ kind: 'coupling', after: members[joint - 1].vehicle });
    else {
      const body = vehicleEnds.findIndex((v, i) => i < members.length && v < relative && relative < vehicleEnds[i + 1]);
      if (body < 0) return null;
      cuts.push({ kind: 'body', vehicle: members[body].vehicle });
    }
  }
  return cuts;
}

function sweptAdmitted(source, actor, walk, tail, target) {
  const ranks = [0];
  for (const cut of target.cuts) {
    const k = target.members.findIndex(m => m.vehicle === (cut.kind === 'body' ? cut.vehicle : cut.after));
    ranks.push(cut.kind === 'body' ? 2 * k + 1 : 2 * (k + 1));
  }
  ranks.push(2 * target.members.length);
  for (let k = 0; k < target.members.length; k++) {
    const first = actor.path.findIndex((_, i) => actor.ranks[i] < 2 * k + 2 && actor.ranks[i + 1] > 2 * k);
    let last = target.path.length - 1;
    while (!(ranks[last] < 2 * k + 2 && ranks[last + 1] > 2 * k)) last--;
    for (let i = first; i <= tail + last; i++) if (!admitsVehicle(source.model.segmentById[walk[i].segment], source.model.stockById[target.members[k].vehicle])) return false;
  }
  return true;
}

function chartSamples(model, members, path) {
  const prefix = [0]; for (const m of members) prefix.push(prefix.at(-1) + model.stockById[m.vehicle].length);
  const length = path.map(s => model.segmentById[s.segment].length), total = length.reduce((a, b) => a + b, 0);
  const lower = Math.max(0, total - length.at(-1) - prefix.at(-1)), upper = Math.min(length[0], total - prefix.at(-1));
  if (lower > upper) return [];
  const events = new Set([lower, upper]); let boundary = 0;
  for (const n of length.slice(0, -1)) { boundary += n; for (const p of prefix) if (lower <= boundary - p && boundary - p <= upper) events.add(boundary - p); }
  const sorted = [...events].sort((a, b) => a - b), samples = [...sorted];
  for (let i = 1; i < sorted.length; i++) samples.push((sorted[i - 1] + sorted[i]) / 2);
  return samples;
}

function moveTracks(source, actor, walk, tail, head, group) {
  const tracks = {};
  for (const segment of source.model.definition.segments) {
    const original = source.tracks[segment.id].order;
    const others = original.filter(o => o.group !== actor);
    const buckets = Array.from({ length: others.length + 1 }, () => []);
    for (let i = tail; i <= head; i++) if (walk[i].segment === segment.id) {
      let position;
      if (i < source.groups.get(actor).path.length) {
        const at = original.findIndex(o => o.group === actor && o.step === i);
        position = original.slice(0, at).filter(o => o.group !== actor).length;
      } else position = walk[i].direction === 1 ? 0 : others.length;
      buckets[position].push({ group: actor, step: i - tail, walkIndex: i, direction: walk[i].direction });
    }
    const order = [];
    for (let i = 0; i <= others.length; i++) {
      buckets[i].sort((a, b) => a.direction === b.direction ? (a.direction === 1 ? b.walkIndex - a.walkIndex : a.walkIndex - b.walkIndex) : a.walkIndex - b.walkIndex);
      order.push(...buckets[i].map(({ group, step }) => ({ group, step })));
      if (others[i]) order.push(others[i]);
    }
    tracks[segment.id] = { order, separation: Array.from({ length: Math.max(0, order.length - 1) }, () => 'gap') };
    for (let i = 1; i < order.length; i++) if (order[i - 1].group !== actor && order[i].group !== actor) {
      const at = original.findIndex(o => o.group === order[i - 1].group && o.step === order[i - 1].step);
      if (at + 1 < original.length && original[at + 1].group === order[i].group && original[at + 1].step === order[i].step) tracks[segment.id].separation[i - 1] = source.tracks[segment.id].separation[at];
    }
  }
  return tracks;
}

function sweptClear(source, actor, walk, head) {
  const old = source.groups.get(actor);
  for (let i = 0; i < head; i++) {
    const order = source.tracks[walk[i].segment].order, others = order.filter(o => o.group !== actor);
    if (i >= old.path.length) { if (others.length) return false; }
    else {
      const at = order.findIndex(o => o.group === actor && o.step === i);
      const ahead = walk[i].direction === 1 ? order.slice(at + 1) : order.slice(0, at);
      if (ahead.some(o => o.group !== actor)) return false;
    }
  }
  return true;
}

function contactVariants(tracks, actor) {
  const places = [];
  for (const [segment, track] of Object.entries(tracks)) for (let i = 0; i < track.separation.length; i++) if ([track.order[i].group, track.order[i + 1].group].includes(actor)) places.push([segment, i]);
  // Most moves have at most a contact at either end; no silent truncation.
  if (places.length > 8) throw Error('Trop de contacts simultanés pour cette recherche locale.');
  return Array.from({ length: 2 ** places.length }, (_, mask) => {
    const variant = structuredClone(tracks);
    places.forEach(([segment, i], k) => { variant[segment].separation[i] = mask & (1 << k) ? 'touch' : 'gap'; }); return variant;
  });
}

/** Enumerate monotone moves to event regions, with automatic clear points.
 * There are no rail cells and no selected numerical witness in this operation.
 */
export function* moves(source, id, direction = 1, options = {}) {
  const original = source.groups.get(id);
  if (!original || !source.poweredGroups.includes(id) || ![1, -1].includes(direction)) return;
  let oriented = source;
  if (direction === -1) {
    const reversed = reverseGroup(original), mapping = [...source.groups.values()].map(g => g.id === id ? { name: id, from: id, sign: -1, offset: original.distance - original.total } : identity(g));
    oriented = assemble(source, [...source.groups.values()].map(g => g.id === id ? reversed : simpleGroup(g)), mapZone(source.zone, mapping));
  }
  if (!oriented) return;
  const actor = oriented.groups.get(id), model = source.model, advanced = oriented.zone.advance(id, 1);
  const queue = [actor.path], emitted = new Set(), maxLegs = options.maxLegs ?? model.definition.segments.length * 2;
  if (!Number.isSafeInteger(maxLegs) || maxLegs < 0) throw Error('Borne de parcours invalide.');
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const walk = queue[cursor], head = walk.length - 1;
    if (!sweptClear(oriented, id, walk, head) || !walkAllowed(oriented, id, walk)) continue;
    // Generate target supports ending on this head segment. All initial support
    // boundaries may be crossed in one monotone move, but no other stock moves.
    let beforeTail = 0;
    for (let tail = 0; tail <= head; tail++) {
      const path = walk.slice(tail), seenCharts = new Set();
      const mapping = [...oriented.groups.values()].map(g => g.id === id ? { name: id, from: id, sign: 1, offset: -beforeTail } : identity(g));
      const zone = mapZone(advanced, mapping);
      for (const sample of chartSamples(model, actor.members, path)) {
        const cuts = cutsFor(model, actor.members, path, sample);
        if (!cuts || seenCharts.has(stableJSON(cuts))) continue;
        seenCharts.add(stableJSON(cuts));
        const target = { id, members: actor.members, path, cuts };
        if (!sweptAdmitted(oriented, actor, walk, tail, target)) continue;
        const groups = [...oriented.groups.values()].map(g => g.id === id ? target : simpleGroup(g));
        for (const tracks of contactVariants(moveTracks(oriented, id, walk, tail, head, target), id)) {
          const result = assemble(source, groups, zone, tracks);
          if (!result || result.key === source.key || emitted.has(result.key)) continue;
          emitted.add(result.key);
          yield { state: result, action: { type: 'move', group: id, direction, walk: structuredClone(walk), tail, cuts: structuredClone(cuts), tracks }, relation: { sign: direction, sourceOffset: direction === 1 ? 0 : original.distance - original.total, targetOffset: beforeTail } };
        }
      }
      beforeTail += model.segmentById[walk[tail].segment].length;
    }
    if (walk.length - actor.path.length >= maxLegs) continue;
    for (const next of nextSteps(model, walk)) {
      // Repeating the same directed edge adds no new route choice with other
      // stock frozen. Keep the first loop closure, then stop extending it.
      if (walk.slice(actor.path.length).some(s => s.segment === next.segment && s.direction === next.direction)) continue;
      queue.push([...walk, next]);
    }
  }
}

export function* couplingTransitions(source) {
  const allEnds = ends(source);
  for (let a = 0; a < allEnds.length; a++) for (let b = a + 1; b < allEnds.length; b++) {
    const x = allEnds[a], y = allEnds[b];
    if (x.group !== y.group && (x.segment === y.segment || x.node.junction === y.node.junction)) {
      const result = couple(source, x.group, x.side, y.group, y.side);
      if (result) yield result;
    }
  }
}

export function* successors(source, options = {}) {
  if (source.model.definition.rules.pushing !== 'coupled') throw Error('La poussée de groupes détachés doit être explicitée : moteur de recherche configuré pour les convois attelés.');
  const emitted = new Set();
  const offer = function* (result) { if (result && !emitted.has(result.state.key)) { emitted.add(result.state.key); yield result; } };
  for (const g of source.groups.values()) for (let at = 1; at < g.members.length; at++) yield* offer(split(source, g.id, at));
  for (const result of couplingTransitions(source)) yield* offer(result);
  for (const id of source.poweredGroups) for (const direction of [1, -1]) for (const result of moves(source, id, direction, options)) yield* offer(result);
}

export function applyLogicalAction(source, action) {
  let result;
  if (action.type === 'split') result = split(source, action.group, action.at);
  else if (action.type === 'couple') result = couple(source, action.a.group, action.a.side, action.b.group, action.b.side);
  else if (action.type === 'move') {
    // Replay through the same transition generator, not by accepting a supplied
    // target state or copying the search's final object.
    for (const candidate of moves(source, action.group, action.direction, { maxLegs: Math.max(source.model.definition.segments.length * 2, action.walk?.length || 0) })) if (stableJSON(candidate.action) === stableJSON(action)) { result = candidate; break; }
  } else throw Error('Action logique inconnue.');
  if (!result) throw Error('Action logique illégale dans cet état.');
  return result.state;
}
