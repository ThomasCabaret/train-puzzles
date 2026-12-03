import { admitsVehicle, matchingRoutes } from './network.js';

const sign = Math.sign;
const absolute = Math.abs;
const reverse = values => values.toReversed().map(value => -value);
const orientation = ({ members, cells }, direction) => direction === 1
  ? { members, cells }
  : { members: reverse(members), cells: reverse(cells) };

/** Unit intervals in the metric network. Signed IDs refer to travel along
 * the segment or against it. Stock, routes and reservations come from the
 * same network definition used by the continuous analysis tools. */
export function graduationGrid(model) {
  const cells = [null], lines = {}, stock = [null, ...model.definition.stock];
  const stockIndex = Object.fromEntries(stock.slice(1).map((vehicle, i) => [vehicle.id, i + 1]));
  const junctions = model.definition.junctions;
  if (junctions.length > 30) throw Error('Trop de jonctions pour cette grille.');
  const bit = Object.fromEntries(junctions.map((junction, i) => [junction.id, 1 << i]));
  const singletonCache = new Map();
  for (const segment of model.definition.segments) {
    const reserves = (segment.reserves || []).reduce((mask, reservation) => mask | bit[reservation.junction], 0);
    lines[segment.id] = Array.from({ length: segment.length }, (_, offset) => {
      const id = cells.length;
      cells.push({ segment: segment.id, offset, reserves, admits: stock.map(v => v && admitsVehicle(segment, v)) });
      return id;
    });
  }
  const routes = new Map(), exits = new Map(), stride = cells.length * 2;
  const routeKey = (a, b) => (a + cells.length) * stride + b + cells.length;
  const enter = [], turnoutAt = new Map();
  for (const s of model.definition.segments) {
    const ids = lines[s.id];
    enter.push([ids[0], s.from], [-ids.at(-1), s.to]);
    for (const direction of [1, -1]) {
      const oriented = direction === 1 ? ids : reverse(ids);
      for (let i = 0; i < oriented.length; i++) {
        const from = oriented[i], next = oriented[i + 1];
        const options = next ? [{ cell: next, reservation: 0 }] : [];
        exits.set(from, options);
        for (const option of options) routes.set(routeKey(from, option.cell), option.reservation);
      }
    }
  }
  for (const [incoming, port] of enter) {
    if (model.junctionById[port.junction].kind === 'turnout') turnoutAt.set(incoming, bit[port.junction]);
  }
  for (const [incoming, port] of enter) for (const [outgoing, other] of enter) {
    if (!matchingRoutes(model, port, other).length) continue;
    const reservation = bit[port.junction];
    exits.get(-incoming).push({ cell: outgoing, reservation });
    routes.set(routeKey(-incoming, outgoing), reservation);
  }

  function group(members, units) {
    if (members.length === 1 ? members[0] < 0 : absolute(members[0]) > absolute(members.at(-1))) {
      members = reverse(members);
      units = reverse(units);
    }
    const rank = Math.min(...members.map(absolute));
    const key = String.fromCharCode(rank, ...members.map(id => id + stock.length), 0,
      ...units.map(id => id + cells.length), 0);
    if (members.length === 1 && singletonCache.has(key)) return singletonCache.get(key);
    let reservations = 0, crossings = 0, offset = 0, powered = false;
    const occupied = new Set();
    for (const member of members) {
      const vehicle = stock[absolute(member)];
      powered ||= vehicle.powered;
      for (let end = offset + vehicle.length; offset < end; offset++) {
        const address = absolute(units[offset]), cell = cells[address];
        if (!cell?.admits[absolute(member)] || occupied.has(address)) return null;
        if (offset > 0) {
          const route = routes.get(routeKey(units[offset - 1], units[offset]));
          if (route === undefined || (crossings & route)) return null;
          crossings |= route;
        }
        occupied.add(address);
        reservations |= cell.reserves;
      }
    }
    if (offset !== units.length) return null;
    const endpoints = (turnoutAt.get(units[0]) || 0) | (turnoutAt.get(-units.at(-1)) || 0);
    if (endpoints & crossings) return null;
    const result = { members, cells: units, rank, key, powered, crossings, endpoints, reservations: crossings | reservations };
    if (members.length === 1) singletonCache.set(key, result);
    return result;
  }

  const state = groups => {
    const ordered = groups.toSorted((a, b) => a.rank - b.rank);
    return { groups: ordered, key: ordered.map(g => g.key).join('') };
  };
  // Two free ends on a turnout may meet. Only a through route conflicts
  // with an end resting on the third branch.
  const conflict = (a, b) => (a.reservations & b.reservations) ||
    (a.crossings & b.endpoints) || (a.endpoints & b.crossings);
  function onTrack(segment, direction, start, members) {
    const ids = lines[segment], length = members.reduce((n, id) => n + stock[absolute(id)].length, 0);
    return group(members, (direction === 1 ? ids : reverse(ids)).slice(start, start + length));
  }

  function* moves(current, selected) {
    for (const actor of selected ? [selected] : current.groups.filter(g => g.powered)) {
      if (!actor.powered) continue;
      const stationary = current.groups.filter(g => g !== actor);
      const occupied = new Set(stationary.flatMap(g => g.cells.map(absolute)));
      const reserved = stationary.reduce((mask, g) => mask | g.reservations, 0);
      const endpoints = stationary.reduce((mask, g) => mask | g.endpoints, 0);
      for (const direction of [1, -1]) {
        const { members, cells: start } = orientation(actor, direction);
        const pending = [{ units: start, extra: [] }], visited = new Set([actor.key]);
        for (let i = 0; i < pending.length; i++) {
          const { units, extra } = pending[i];
          for (const next of exits.get(units.at(-1))) {
            if ((reserved | endpoints) & next.reservation || occupied.has(absolute(next.cell))) continue;
            const target = [...units.slice(1), next.cell], moved = group(members, target);
            if (!moved || stationary.some(g => conflict(g, moved)) || visited.has(moved.key)) continue;
            visited.add(moved.key);
            const prefix = [...extra, next.cell];
            pending.push({ units: target, extra: prefix });
            yield {
              state: state([...stationary, moved]), actor, moved, direction,
              walk: [...start, ...prefix], distance: prefix.length
            };
          }
        }
      }
    }
  }

  function* couplings(current) {
    for (const actor of current.groups) {
      for (let at = 1, offset = stock[absolute(actor.members[0])].length; at < actor.members.length; offset += stock[absolute(actor.members[at++])].length) {
        const a = group(actor.members.slice(0, at), actor.cells.slice(0, offset));
        const b = group(actor.members.slice(at), actor.cells.slice(offset));
        const stationary = current.groups.filter(g => g !== actor);
        if (conflict(a, b) || stationary.some(g => conflict(g, a) || conflict(g, b))) continue;
        yield { state: state([...stationary, a, b]), type: 'split', actor, at };
      }
    }
    for (let i = 0; i < current.groups.length; i++) for (let j = i + 1; j < current.groups.length; j++) {
      const x = current.groups[i], y = current.groups[j];
      for (const d of [1, -1]) for (const e of [1, -1]) {
        const a = orientation(x, d), b = orientation(y, e);
        if (!routes.has(routeKey(a.cells.at(-1), b.cells[0]))) continue;
        const left = a.members.at(-1), right = b.members[0];
        if (!stock[absolute(left)][left > 0 ? 'front' : 'rear'].coupler ||
            !stock[absolute(right)][right > 0 ? 'rear' : 'front'].coupler) continue;
        const merged = group([...a.members, ...b.members], [...a.cells, ...b.cells]);
        const stationary = current.groups.filter(g => g !== x && g !== y);
        if (!merged || stationary.some(g => conflict(g, merged))) continue;
        yield { state: state([...stationary, merged]), type: 'couple', x, y, d, e };
      }
    }
  }

  function fromPlacement(logical, placement) {
    const groups = [...logical.groups.values()].map(g => {
      const distance = placement[g.id];
      if (!Number.isSafeInteger(distance)) throw Error('Position entre deux graduations.');
      const units = g.path.flatMap(s => s.direction === 1 ? lines[s.segment] : reverse(lines[s.segment]));
      return group(g.members.map(m => (m.forward ? 1 : -1) * stockIndex[m.vehicle]), units.slice(distance, distance + g.total));
    });
    if (groups.some((a, i) => !a || groups.slice(0, i).some(b => conflict(a, b)))) {
      throw Error('Aiguillage occupé par une extrémité.');
    }
    return state(groups);
  }

  function singles(g) {
    let offset = 0;
    return g.members.map(member => {
      const start = offset;
      offset += stock[absolute(member)].length;
      return group([member], g.cells.slice(start, offset));
    });
  }
  const bare = current => state(current.groups.flatMap(singles));

  /** Enumerate moving blocks within the zero-cost coupling closure. All
   * inactive vehicles can be left detached when searching a puzzle. */
  function* maneuvers(current) {
    const seen = new Set(), options = new Set();
    const pending = current.groups.filter(g => g.powered);
    const push = next => {
      if (next && !seen.has(next.key)) { seen.add(next.key); pending.push(next); }
    };
    for (let i = 0; i < pending.length; i++) {
      const actor = pending[i], ids = new Set(actor.members.map(absolute));
      const stationary = current.groups.filter(g => !ids.has(g.rank));
      if (!stationary.some(g => conflict(g, actor))) {
        const prepared = state([...stationary, actor]);
        for (const turn of moves(prepared, actor)) {
          const layout = state([...stationary, ...singles(turn.moved)]);
          if (options.has(layout.key)) continue;
          options.add(layout.key);
          yield { ...turn, layout };
        }
      }
      for (const direction of [1, -1]) {
        const a = orientation(actor, direction), left = a.members.at(-1);
        if (!stock[absolute(left)][left > 0 ? 'front' : 'rear'].coupler) continue;
        for (const b of stationary) for (const side of [1, -1]) {
          const end = orientation(b, side), right = end.members[0];
          if (!stock[absolute(right)][right > 0 ? 'rear' : 'front'].coupler ||
              !routes.has(routeKey(a.cells.at(-1), end.cells[0]))) continue;
          push(group([...a.members, right], [...a.cells, ...end.cells]));
        }
      }
    }
  }
  return { model, stock, cells, stockIndex, lines, junctionBits: bit, exits, turnoutAt, state, group, onTrack, fromPlacement, moves, couplings, bare, maneuvers };
}

/** Collapse adjacent unit intervals on the same segment for the renderer. */
export function segmentWalk(grid, units) {
  const path = [];
  for (const code of units) {
    const { segment, offset } = grid.cells[absolute(code)], direction = sign(code);
    const current = path.at(-1);
    if (!current || current.segment !== segment || current.direction !== direction || current.last + direction !== offset) {
      path.push({ segment, direction, start: offset, last: offset, size: 1 });
    } else {
      current.last = offset;
      current.size++;
    }
  }
  return path;
}
