import { buffer, compileNetwork, turnout } from './network.js';
import { group, member } from './examples.js';
import { graduationGrid } from './grid.js';

const port = (junction, name = 'end') => ({ junction, port: name });
const track = (id, from, to, length) => ({ id, from, to, length });

export function formationNetwork(family, sizes) {
  if (family === 'triangulaire') {
    const [entry, exit, direct, left, right, siding] = sizes;
    return {
      junctions: [turnout('J', 'entry', ['direct', 'left']), turnout('K', 'exit', ['direct', 'right']),
        turnout('M', 'siding', ['left', 'right']), ...['W', 'E', 'S'].map(buffer)],
      segments: [
        track('entry', port('W'), port('J', 'entry'), entry),
        track('exit', port('K', 'exit'), port('E'), exit),
        track('direct', port('J', 'direct'), port('K', 'direct'), direct),
        track('left', port('J', 'left'), port('M', 'left'), left),
        track('right', port('M', 'right'), port('K', 'right'), right),
        track('siding', port('M', 'siding'), port('S'), siding)
      ]
    };
  }
  if (['raquette', 'triangle', 'triangle-filtre'].includes(family)) {
    const triangle = family !== 'raquette';
    const [entry, left, right, cross, west, east] = sizes;
    return {
      junctions: [
        turnout('J', 'entry', ['left', 'right']),
        turnout('K', triangle ? 'west' : 'left', triangle ? ['left', 'cross'] : ['cross', 'west']),
        turnout('M', triangle ? 'east' : 'right', triangle ? ['right', 'cross'] : ['cross', 'east']),
        ...['E', 'W', 'T'].map(buffer)
      ],
      segments: [
        track('entry', port('E'), port('J', 'entry'), entry),
        track('left', port('J', 'left'), port('K', 'left'), left),
        { ...track('cross', port('K', 'cross'), port('M', 'cross'), cross),
          ...(family === 'triangle-filtre' && { admits: { kinds: ['engine'] } }) },
        track('right', port('M', 'right'), port('J', 'right'), right),
        track('west', port('K', 'west'), port('W'), west),
        track('east', port('M', 'east'), port('T'), east)
      ]
    };
  }
  const [entry, exit, ...internal] = sizes;
  if (family === 'un-tiroir') {
    const [siding] = internal;
    return {
      junctions: [turnout('K', 'exit', ['entry', 'east']), ...['W', 'E', 'B'].map(buffer)],
      segments: [
        track('entry', port('W'), port('K', 'entry'), entry),
        track('exit', port('K', 'exit'), port('E'), exit),
        track('east', port('K', 'east'), port('B'), siding)
      ]
    };
  }
  if (family === 'evitement') {
    const [upper, middle, lower, siding] = internal;
    return {
      junctions: [turnout('J', 'entry', ['upper', 'lower']), turnout('M', 'upper', ['middle', 'siding']),
        turnout('K', 'exit', ['middle', 'lower']), ...['W', 'E', 'S'].map(buffer)],
      segments: [
        track('entry', port('W'), port('J', 'entry'), entry),
        track('exit', port('K', 'exit'), port('E'), exit),
        track('upper', port('J', 'upper'), port('M', 'upper'), upper),
        track('middle', port('M', 'middle'), port('K', 'middle'), middle),
        track('lower', port('J', 'lower'), port('K', 'lower'), lower),
        track('siding', port('M', 'siding'), port('S'), siding)
      ]
    };
  }
  const [middle, west, east, extension, siding] = internal;
  const reversing = family === 'rebroussements';
  return {
    junctions: [reversing ? turnout('J', 'west', ['entry', 'middle']) : turnout('J', 'entry', ['middle', 'west']),
      reversing ? turnout('K', 'east', ['exit', 'middle']) : turnout('K', 'exit', [extension ? 'extension' : 'middle', 'east']),
      ...['W', 'E', 'A', 'B'].map(buffer),
      ...(extension ? [turnout('M', 'middle', ['extension', 'siding']), buffer('S')] : [])],
    segments: [
      track('entry', port('W'), port('J', 'entry'), entry),
      track('exit', port('K', 'exit'), port('E'), exit),
      track('middle', port('J', 'middle'), port(extension ? 'M' : 'K', 'middle'), middle),
      track('west', port('J', 'west'), port('A'), west),
      track('east', port('K', 'east'), port('B'), east),
      ...(extension ? [track('extension', port('M', 'extension'), port('K', 'extension'), extension),
        track('siding', port('M', 'siding'), port('S'), siding)] : [])
    ]
  };
}

export function formationPuzzle({ id, title, labels, family, sizes, engine, wagons, initialOrder, order, stockLengths = [] }) {
  const stock = [{ id: 'L', kind: 'engine', length: engine }, ...Array.from({ length: wagons },
    (_, i) => ({ id: `W${i + 1}`, kind: 'wagon', length: stockLengths[i] ?? 1 }))];
  const wagonIds = stock.slice(1).map(vehicle => vehicle.id);
  const definition = { id, version: 1, stock, ...formationNetwork(family, sizes) };
  const entry = 'entry', departure = definition.segments.some(segment => segment.id === 'exit');
  const goal = {
    type: 'formation', engine: 'L', segment: departure ? 'exit' : entry, direction: departure ? 1 : -1,
    order: ['L', ...(order ?? wagonIds)]
  };
  return {
    id, title, labels, family, definition,
    initial: { puzzle: id, version: 1, groups: [group('L', ['L', ...(initialOrder ?? wagonIds)].reverse().map(id => member(id)), entry)] },
    placement: { L: 0 },
    goal: { type: 'all', goals: [goal] }
  };
}

// Read the coupled formation's physical goal even while the solver uses
// detached layouts. On one straight segment these vehicles can be coupled
// at zero cost exactly when their cells are consecutive in this order.
export function formationOrder(grid, layout, { segment, direction, engine }) {
  const positions = grid.bare(layout).groups.map(body => {
    const cells = body.cells.map(code => grid.cells[Math.abs(code)]);
    if (cells.some(cell => cell.segment !== segment)) return null;
    const offsets = cells.map(cell => cell.offset);
    return { id: grid.stock[body.rank].id, direction: Math.sign(body.cells[0]), start: Math.min(...offsets), end: Math.max(...offsets) + 1 };
  });
  if (positions.some(position => !position)) return null;
  positions.sort((a, b) => a.start - b.start);
  if (positions.some((position, i) => i && position.start !== positions[i - 1].end)) return null;
  if (direction === 1) positions.reverse();
  if (positions[0].id !== engine || positions[0].direction !== direction) return null;
  return positions.map(position => position.id);
}

export function initialFormation(puzzle) {
  const grid = graduationGrid(compileNetwork(puzzle.definition));
  const members = puzzle.initial.groups[0].members.map(({ vehicle }) => grid.stockIndex[vehicle]);
  return { grid, initial: grid.state([grid.onTrack('entry', 1, 0, members)]) };
}

export function formationTargets(grid, { segment, direction, order }, { atBuffer = false } = {}) {
  const ids = order.map(id => grid.stockIndex[id]);
  const size = ids.reduce((length, id) => length + grid.stock[id].length, 0);
  const room = grid.lines[segment].length - size;
  const targets = [];
  for (let mask = 0; mask < 2 ** (ids.length - 1); mask++) {
    const members = ids.map((id, i) => (i === 0 || mask & (1 << (i - 1))) ? -id : id);
    for (let start = 0; start <= (atBuffer ? 0 : room); start++) {
      targets.push(grid.state([grid.onTrack(segment, -direction, start, members)]));
    }
  }
  return targets;
}
