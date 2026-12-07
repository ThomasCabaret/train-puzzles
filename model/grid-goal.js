import { validateGoal } from './goal-definition.js';

const sameOrder = (actual, expected) => actual.length === expected.length &&
  actual.every((id, i) => id === expected[i]);

/** Compile a goal once. Both progress indicators and victory evaluate the
 * same formula on grid cells, vehicle directions and attached groups. */
export function compileGridGoal(grid, goal) {
  validateGoal(grid.model, goal);
  const { cells, stock, stockIndex } = grid;

  function read(state) {
    const vehicles = Array(stock.length);
    for (const group of state.groups) {
      let start = 0;
      for (const [index, member] of group.members.entries()) {
        const id = Math.abs(member), end = start + stock[id].length;
        vehicles[id] = { group, index, start, end, forward: member > 0,
          direction: Math.sign(member * group.cells[start]) };
        start = end;
      }
    }
    return vehicles;
  }

  function occupies(vehicle, segment, range) {
    for (let i = vehicle.start; i < vehicle.end; i++) {
      const cell = cells[Math.abs(vehicle.group.cells[i])];
      if (cell.segment !== segment || (range && (cell.offset < range[0] || cell.offset >= range[1]))) return false;
    }
    return true;
  }

  function trackOrder(vehicles, segment, direction) {
    const firstOffset = vehicle => {
      let first = Infinity;
      for (let i = vehicle.start; i < vehicle.end; i++) {
        const cell = cells[Math.abs(vehicle.group.cells[i])];
        if (cell.segment === segment) first = Math.min(first, cell.offset * direction);
      }
      return first;
    };
    return vehicles.flatMap((vehicle, id) => {
      const offset = firstOffset(vehicle);
      return Number.isFinite(offset) ? [{ id, offset }] : [];
    }).sort((a, b) => a.offset - b.offset).map(({ id }) => id);
  }

  function compile({ type, goals, vehicle, segment, direction = 1, range, alone, order, route, engine, a, b }) {
    if (type === 'all') {
      const clauses = goals.map(compile);
      return vehicles => clauses.every(check => check(vehicles));
    }
    if (type === 'onSegment' || type === 'orientation') {
      const id = stockIndex[vehicle];
      if (range !== undefined && (!Array.isArray(range) || range.length !== 2 || !range.every(Number.isSafeInteger) ||
          range[0] < 0 || range[0] >= range[1] || range[1] > grid.lines[segment].length)) {
        throw Error('Intervalle d’objectif invalide.');
      }
      return vehicles => {
        const body = vehicles[id];
        return (!alone || body.group.members.length === 1) && occupies(body, segment, range) &&
          (type === 'onSegment' || body.direction === direction);
      };
    }
    if (type === 'coupled') {
      const first = stockIndex[a.vehicle], second = stockIndex[b.vehicle];
      return vehicles => {
        const x = vehicles[first], y = vehicles[second];
        const toRight = (a.end === 'front') === x.forward;
        return x.group === y.group && y.index === x.index + (toRight ? 1 : -1) &&
          ((b.end === 'front') === y.forward) !== toRight;
      };
    }
    const ids = order.map(id => stockIndex[id]), engineId = stockIndex[engine];
    if (type === 'orderOnRoute') {
      const routeCells = route.flatMap(({ segment, direction }) =>
        direction === 1 ? grid.lines[segment] : grid.lines[segment].toReversed());
      const offsets = new Map(routeCells.map((cell, offset) => [cell, offset]));
      return vehicles => {
        let previous = -1;
        for (const id of ids) {
          const { group, start, end } = vehicles[id];
          const positions = group.cells.slice(start, end).map(cell => offsets.get(Math.abs(cell)));
          if (positions.some(position => position === undefined || position <= previous)) return false;
          previous = Math.max(...positions);
        }
        return true;
      };
    }
    if (type === 'chain') {
      return vehicles => {
        const { group } = vehicles[ids[0]];
        const members = group.members.map(Math.abs);
        const matches = ordered => sameOrder(ordered, ids);
        const forward = matches(members), backward = matches(members.toReversed());
        return (forward || backward) && (!engine || (ids[0] === engineId && stock[engineId].powered &&
          (forward ? !vehicles[engineId].forward : vehicles[engineId].forward)));
      };
    }
    const isFormation = type === 'formation';
    const readDirection = isFormation ? -direction : direction;
    return vehicles => {
      if (!ids.every(id => occupies(vehicles[id], segment)) ||
          !sameOrder(trackOrder(vehicles, segment, readDirection), ids)) return false;
      if (!isFormation) return true;
      const { group } = vehicles[ids[0]];
      return ids.every(id => vehicles[id].group === group) &&
        (!engine || (ids[0] === engineId && stock[engineId].powered &&
          vehicles[engineId].direction === direction && group.members.length === ids.length));
    };
  }

  const clauses = (goal.type === 'all' ? goal.goals : [goal]).map(compile);
  return {
    matches(state) {
      const vehicles = read(state);
      return clauses.every(check => check(vehicles));
    },
    progress(state) {
      const vehicles = read(state);
      return clauses.map(check => check(vehicles));
    }
  };
}
