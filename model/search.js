import { compileNetwork } from './network.js';
import { compileState } from './state.js';
import { evaluateAbstractGoal } from './abstract-goal.js';
import { validateGoal } from './goal-definition.js';
import { successors, applyLogicalAction } from './transitions.js';

function canonicalParts(state) {
  const data = JSON.parse(state.key), zone = JSON.parse(data.zone);
  delete data.zone;
  return { shape: JSON.stringify(data), zone };
}
export function zoneIncluded(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < a.length; j++) {
    const x = a[i][j], y = b[i][j];
    if (!y) continue;
    if (!x || x[0] > y[0] || (x[0] === y[0] && !x[1] && y[1])) return false;
  }
  return true;
}

function distances(model) {
  const result = {};
  for (const origin of model.definition.segments) {
    const d = { [origin.id]: 0 }, queue = [origin.id];
    for (let i = 0; i < queue.length; i++) {
      const current = model.segmentById[queue[i]];
      for (const other of model.definition.segments) if (d[other.id] == null && [current.from, current.to].some(a => [other.from, other.to].some(b => a.junction === b.junction))) { d[other.id] = d[current.id] + 1; queue.push(other.id); }
    }
    result[origin.id] = d;
  }
  return result;
}

function heuristic(state, goal, distance) {
  const toSegment = (vehicle, segment) => Math.min(...state.vehicles.get(vehicle).segments.map(s => distance[s][segment] ?? 100));
  if (goal.type === 'all') return goal.goals.reduce((sum, g) => sum + heuristic(state, g, distance), 0);
  if (goal.type === 'onSegment' || goal.type === 'orientation') return toSegment(goal.vehicle, goal.segment) * 2 + (evaluateAbstractGoal(state, goal) ? 0 : 1);
  if (goal.type === 'formation' || goal.type === 'orderOnSegment') {
    const travel = goal.order.reduce((s, id) => s + toSegment(id, goal.segment) * 2, 0);
    const components = new Set(goal.order.map(id => state.vehicles.get(id).group)).size;
    return travel + (goal.engine ? toSegment(goal.engine, goal.segment) * 6 : 0) + (components - 1) * 2 + (evaluateAbstractGoal(state, goal) ? 0 : 2);
  }
  if (goal.type === 'chain') {
    const components = new Set(goal.order.map(id => state.vehicles.get(id).group)).size;
    let adjacency = 0;
    for (let i = 1; i < goal.order.length; i++) {
      if (!state.couplings.some(pair => pair.some(e => e.vehicle === goal.order[i - 1]) && pair.some(e => e.vehicle === goal.order[i]))) adjacency++;
    }
    return (components - 1) * 2 + adjacency * 2 + (evaluateAbstractGoal(state, goal) ? 0 : 1);
  }
  return evaluateAbstractGoal(state, goal) ? 0 : 1;
}

/** Graph search over symbolic states and continuous reachability zones.
 * Parent links reconstruct actual actions. Bounds are reported, never called
 * proofs of impossibility. Weighted mode seeks a legal solution, not an optimum.
 */
export function search(definition, initial, goal, options = {}) {
  const model = definition.segmentById ? definition : compileNetwork(definition);
  validateGoal(model, goal);
  const start = initial.groups instanceof Map ? initial : compileState(model, initial);
  const started = performance.now(), distance = distances(model);
  const maxStates = options.maxStates ?? 20000, maxMs = options.maxMs ?? 30000, weight = options.weight ?? 3;
  if (!Number.isSafeInteger(maxStates) || maxStates < 0 || !Number.isFinite(maxMs) || maxMs < 0 || !Number.isFinite(weight) || weight < 0) throw Error('Budget ou poids de recherche invalide.');
  const heap = [], visited = new Map(); let expanded = 0, generated = 0, best = Infinity;
  function push(node) {
    const parts = canonicalParts(node.state), previous = visited.get(parts.shape) || [];
    if (previous.some(zone => zoneIncluded(parts.zone, zone))) return;
    visited.set(parts.shape, [...previous.filter(zone => !zoneIncluded(zone, parts.zone)), parts.zone]);
    node.shape = parts.shape; node.zone = parts.zone;
    node.score = node.depth + weight * heuristic(node.state, goal, distance) + [...node.state.groups.values()].reduce((s, g) => s + g.path.length - 1, 0) * .2;
    heap.push(node); let i = heap.length - 1;
    while (i) { const p = (i - 1) >> 1; if (heap[p].score <= node.score) break; heap[i] = heap[p]; i = p; } heap[i] = node;
  }
  function pop() {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      while (true) { let child = i * 2 + 1; if (child >= heap.length) break; if (child + 1 < heap.length && heap[child + 1].score < heap[child].score) child++; if (heap[child].score >= last.score) break; heap[i] = heap[child]; i = child; } heap[i] = last;
    }
    return top;
  }
  push({ state: start, parent: null, action: null, depth: 0 });
  while (heap.length) {
    if (expanded >= maxStates || performance.now() - started > maxMs) return { status: 'limit', expanded, generated, elapsedMs: performance.now() - started, reason: expanded >= maxStates ? 'maxStates' : 'maxMs' };
    const current = pop();
    if ((visited.get(current.shape) || []).some(z => zoneIncluded(current.zone, z) && !zoneIncluded(z, current.zone))) continue;
    if (evaluateAbstractGoal(current.state, goal)) {
      const actions = []; for (let n = current; n.parent; n = n.parent) actions.unshift(n.action);
      return { status: 'solved', actions, final: current.state, expanded, generated, elapsedMs: performance.now() - started };
    }
    expanded++;
    const h = heuristic(current.state, goal, distance);
    if (h < best) { best = h; options.onProgress?.({ expanded, generated, distance: h, depth: current.depth }); }
    for (const next of successors(current.state, options)) {
      generated++; push({ state: next.state, parent: current, action: next.action, depth: current.depth + 1 });
    }
  }
  return { status: 'exhausted', expanded, generated, elapsedMs: performance.now() - started };
}

export function replay(definition, initial, actions, goal) {
  const model = definition.segmentById ? definition : compileNetwork(definition);
  let state = compileState(model, initial);
  const states = [state];
  for (const action of actions) { state = applyLogicalAction(state, action); states.push(state); }
  return { state, states, solved: goal ? evaluateAbstractGoal(state, goal) : undefined };
}
