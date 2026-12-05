import { compileNetwork } from '../model/network.js';
import { compileState } from '../model/state.js';
import { graduationGrid, segmentWalk } from '../model/grid.js';
import { compileGridGoal } from '../model/grid-goal.js';
import { stableJSON } from '../model/canonical.js';

const abs = Math.abs;
const idOf = (grid, g) => grid.stock[g.rank].id;

/** Project a discrete state onto the existing path-based drawing contract. */
export function projectGrid(grid, state) {
  const placement = {}, blocks = {}, groups = [];
  for (const g of state.groups) {
    const id = idOf(grid, g), runs = segmentWalk(grid, g.cells);
    const members = g.members.map(m => ({ vehicle: grid.stock[abs(m)].id, forward: m > 0 }));
    const prefixes = [0];
    for (const m of members) prefixes.push(prefixes.at(-1) + grid.model.stockById[m.vehicle].length);
    let passed = 0;
    const cuts = runs.slice(0, -1).map(run => {
      passed += run.size;
      const joint = prefixes.indexOf(passed);
      return joint > 0 ? { kind: 'coupling', after: members[joint - 1].vehicle } :
        { kind: 'body', vehicle: members[prefixes.findIndex(x => x > passed) - 1].vehicle };
    });
    const path = runs.map(({ segment, direction, start, last }, step) => {
      (blocks[segment] ||= []).push({ group: id, step, low: Math.min(start, last), high: Math.max(start, last) + 1 });
      return { segment, direction };
    });
    const first = runs[0];
    placement[id] = first.direction === 1 ? first.start : grid.lines[first.segment].length - 1 - first.start;
    groups.push({ id, members, path, cuts });
  }
  const tracks = Object.fromEntries(Object.entries(blocks).map(([segment, list]) => {
    list.sort((a, b) => a.low - b.low);
    return [segment, { order: list.map(({ group, step }) => ({ group, step })),
      separation: list.slice(1).map((next, i) => list[i].high === next.low ? 'touch' : 'gap') }];
  }));
  const logical = compileState(grid.model, { version: 1, puzzle: grid.model.definition.id, groups, tracks });
  if (!logical.zone.accepts(placement)) throw Error('Configuration discrète incompatible avec le réseau.');
  return { logical, placement };
}

function actionFor(grid, turn) {
  if (turn.type === 'split') return { type: 'split', group: idOf(grid, turn.actor), at: turn.at };
  return { type: 'couple', a: { group: idOf(grid, turn.x), side: turn.d === 1 ? 'end' : 'start' },
    b: { group: idOf(grid, turn.y), side: turn.e === 1 ? 'start' : 'end' } };
}

function* reachableMoves(grid, start, actor) {
  const queue = [{ state: start, leader: actor, path: [] }], seen = new Set([start.key]);
  for (const node of queue) for (const turn of grid.moves(node.state, node.leader)) {
    if (seen.has(turn.state.key)) continue;
    seen.add(turn.state.key);
    const position = { state: turn.state, leader: turn.moved, path: [...node.path, turn] };
    queue.push(position);
    yield position;
  }
}

function consecutive(grid, from, to) {
  const moves = to.count - from.count;
  if (moves < 0 || from.current.key === to.current.key) return false;
  if (!moves) return [...grid.couplings(from.current)].some(turn => turn.state.key === to.current.key);
  const changed = from.current.groups.filter(group => !to.current.groups.some(next => next.key === group.key));
  if (changed.length !== 1 || !changed[0].powered) return false;
  for (const position of reachableMoves(grid, from.current, changed[0])) {
    if (position.path.length > moves) return false;
    if (position.state.key === to.current.key) return position.path.length === moves;
  }
  return false;
}

export class GridSession {
  constructor(puzzle, saved) {
    this.puzzle = puzzle;
    this.model = compileNetwork(puzzle.definition);
    this.grid = graduationGrid(this.model);
    this.goal = compileGridGoal(this.grid, puzzle.goal);
    this.initial = this.grid.fromPlacement(compileState(this.model, puzzle.initial), puzzle.placement);
    this.saveSignature = stableJSON({ network: this.model.signature, initial: this.initial.key, goal: puzzle.goal });
    this.current = this.initial;
    this.count = 0;
    this.history = [];
    this.future = [];
    this.projections = new WeakMap();
    if (saved) {
      const signature = saved.version === 5 ? this.saveSignature : this.model.signature;
      if (![2, 3, 4, 5].includes(saved.version) || saved.signature !== signature) throw Error('Sauvegarde incompatible.');
      const load = snapshot => {
        const logical = compileState(this.model, snapshot.logical);
        if (!logical.zone.accepts(snapshot.placement) || !Number.isSafeInteger(snapshot.count) || snapshot.count < 0) throw Error('Sauvegarde invalide.');
        return { current: this.grid.fromPlacement(logical, snapshot.placement), count: snapshot.count };
      };
      Object.assign(this, load(saved.current));
      for (const [source, stack] of [[saved.history, this.history], [saved.future, this.future]]) {
        const undoing = stack === this.history;
        let neighbor = this;
        for (const item of (Array.isArray(source) ? source : []).toReversed()) {
          // Old saves could keep snapshots from before a restart.
          if (saved.version < 4 && undoing && neighbor.count === 0 && neighbor.current.key === this.initial.key) break;
          const snapshot = load(item);
          const [from, to] = undoing ? [snapshot, neighbor] : [neighbor, snapshot];
          if (!consecutive(this.grid, from, to)) throw Error('Historique incompatible.');
          stack.push(snapshot);
          neighbor = snapshot;
        }
        stack.reverse();
      }
      const start = this.history[0] || this;
      if (start.count !== 0 || start.current.key !== this.initial.key) throw Error('Départ de la sauvegarde incompatible.');
    }
    this.updateProjection();
  }
  project(current) {
    if (!this.projections.has(current)) this.projections.set(current, projectGrid(this.grid, current));
    return this.projections.get(current);
  }
  updateProjection() { Object.assign(this, this.project(this.current)); }
  snapshot({ current, count } = this) {
    const { logical, placement } = this.project(current);
    return { logical: logical.state, placement, count };
  }
  serialize() {
    return { version: 5, signature: this.saveSignature, current: this.snapshot(),
      history: this.history.map(item => this.snapshot(item)), future: this.future.map(item => this.snapshot(item)) };
  }
  groupOf(vehicle) { return this.logical.vehicles.get(vehicle)?.group; }
  get couplings() {
    return [...this.grid.couplings(this.current)].filter(t => t.type === 'couple').map(t => ({ action: actionFor(this.grid, t) }));
  }
  get solved() { return this.goal.matches(this.current); }
  get goalProgress() { return this.goal.progress(this.current); }
  remember() {
    this.history.push({ current: this.current, count: this.count });
    this.future.length = 0;
  }
  toggle(action) {
    const match = [...this.grid.couplings(this.current)].find(t => JSON.stringify(actionFor(this.grid, t)) === JSON.stringify(action));
    if (!match) throw Error('Cet attelage n’est pas disponible.');
    this.remember();
    this.current = match.state;
    this.updateProjection();
  }
  restoreFrom(source, destination) {
    const snapshot = source.pop();
    if (!snapshot) return false;
    destination.push({ current: this.current, count: this.count });
    Object.assign(this, snapshot);
    this.updateProjection();
    return true;
  }
  undo() { return this.restoreFrom(this.history, this.future); }
  redo() { return this.restoreFrom(this.future, this.history); }
  reset() {
    this.history.length = 0;
    this.future.length = 0;
    this.current = this.initial;
    this.count = 0;
    this.updateProjection();
  }

  /** One edge of local reachability is one continuous driving maneuver. */
  plan(vehicle) {
    const index = this.grid.stockIndex[vehicle], actor = this.current.groups.find(g => g.members.some(m => abs(m) === index));
    if (!actor?.powered) return { choices: [] };
    return { choices: Array.from(reachableMoves(this.grid, this.current, actor), node => this.choice(node.path, vehicle)) };
  }
  choice(turns, vehicle) {
    let from = this, lead = this.current, distance = 0;
    const legs = turns.map(turn => {
      const group = idOf(this.grid, turn.actor), to = this.project(turn.state);
      const walk = segmentWalk(this.grid, turn.walk).map(({ segment, direction }) => ({ segment, direction }));
      const old = from.logical.groups.get(group);
      const sourceOffset = turn.direction === 1 ? 0 : old.distance - old.total;
      const start = turn.direction * from.placement[group] + sourceOffset;
      const targetOffset = start + turn.distance - to.placement[group];
      const leg = { from: { logical: from.logical, placement: from.placement }, to,
        action: { group, direction: turn.direction, walk }, relation: { sign: turn.direction, sourceOffset, targetOffset } };
      lead = turn.state;
      distance += turn.distance;
      from = to;
      return leg;
    });
    const group = turns[0].actor, id = idOf(this.grid, group), g = from.logical.groups.get(id);
    const last = turns.at(-1).moved, segment = g.path.length === 1 ? g.path[0].segment : null;
    const marked = last.cells.map(c => this.grid.cells[abs(c)]);
    const repere = marked[0].offset + Number(last.cells[0] < 0);
    const contact = [...this.grid.couplings(lead)].find(t => t.type === 'couple' && (t.x === last || t.y === last));
    return { ...from, startKey: this.current.key, endKey: lead.key, group: id, vehicle, legs, route: turns,
      distance, segment, repere, contact: contact && actionFor(this.grid, contact),
      kind: contact ? 'contact' : g.cuts.some(c => c.kind === 'coupling') ? 'junction' : segment ? 'park' : 'partial' };
  }
  commit(choice) {
    if (this.current.key !== choice.startKey) throw Error('La destination a expiré.');
    let next = this.current;
    for (const turn of choice.route) {
      const actor = next.groups.find(g => g.key === turn.actor.key);
      const move = actor && [...this.grid.moves(next, actor)].find(t => t.state.key === turn.state.key && t.direction === turn.direction && t.walk.join(',') === turn.walk.join(','));
      if (!move) throw Error('Manœuvre invalide.');
      next = move.state;
    }
    if (next.key !== choice.endKey) throw Error('Arrivée incohérente.');
    this.remember();
    this.current = next;
    this.count += choice.legs.length;
    this.updateProjection();
  }
  actionFor(turn) { return actionFor(this.grid, turn); }
}
