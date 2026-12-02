/**
 * Pure, deterministic railway engine. Logical rail lengths are independent of
 * the SVG drawing. A cell is a quarter wagon in the supplied scenarios.
 * Consists occupy an ordered, contiguous path; only a powered consist can move.
 */
export const clone = (value) => structuredClone(value);
export const nodeCell = (id) => `@${id}`;
export const edgeCell = (id, index) => `${id}:${index}`;

export function makeNetwork(definition) {
  const cells = {};
  const edges = Object.fromEntries(definition.edges.map((edge) => [edge.id, edge]));
  const nodes = Object.fromEntries(definition.nodes.map((node) => [node.id, node]));
  for (const node of definition.nodes) {
    cells[nodeCell(node.id)] = { id: nodeCell(node.id), node: node.id, x: node.x, y: node.y, neighbors: [], edges: [] };
  }
  for (const edge of definition.edges) {
    if (!nodes[edge.from] || !nodes[edge.to] || !Number.isInteger(edge.length) || edge.length < 1) throw Error(`Voie invalide : ${edge.id}`);
    const from = nodes[edge.from], to = nodes[edge.to];
    const points = smoothPoints([from, ...(edge.via || []), to]);
    edge.points = points;
    const path = [nodeCell(edge.from)];
    for (let i = 1; i <= edge.length; i++) {
      const t = i / (edge.length + 1);
      const pos = pointOnPolyline(points, t);
      const id = edgeCell(edge.id, i);
      cells[id] = { id, edge: edge.id, index: i, ...pos, neighbors: [], allowed: edge.allowed || null };
      path.push(id);
    }
    path.push(nodeCell(edge.to));
    edge.path = path;
    for (let i = 1; i < path.length; i++) {
      cells[path[i - 1]].neighbors.push(path[i]);
      cells[path[i]].neighbors.push(path[i - 1]);
    }
    cells[path[0]].edges.push(edge.id);
    cells[path.at(-1)].edges.push(edge.id);
  }
  for (const node of definition.nodes) {
    const cell = cells[nodeCell(node.id)];
    if (cell.neighbors.length > 2) {
      const sw = node.switch;
      if (!sw || cell.neighbors.length !== 3 || !cell.edges.includes(sw.stem) || sw.branches.length !== 2 || new Set([sw.stem, ...sw.branches]).size !== 3 || sw.branches.some(id => !cell.edges.includes(id))) throw Error(`Aiguillage invalide : ${node.id}`);
    }
  }
  return { cells, edges, nodes };
}

/** Catmull–Rom sampling used only for the drawing, never for capacities. */
export function smoothPoints(points) {
  if (points.length < 3) return points;
  const result = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(points.length - 1, i + 2)];
    for (let j = 0; j < 16; j++) {
      const t = j / 16, t2 = t * t, t3 = t2 * t;
      const value = axis => .5 * ((2 * b[axis]) + (-a[axis] + c[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t2 + (-a[axis] + 3 * b[axis] - 3 * c[axis] + d[axis]) * t3);
      result.push({ x: value('x'), y: value('y') });
    }
  }
  result.push(points.at(-1));
  return result;
}

export function pointOnPolyline(points, t) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let distance = Math.max(0, Math.min(1, t)) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (distance <= lengths[i] || i === lengths.length - 1) {
      const f = lengths[i] ? distance / lengths[i] : 0;
      return { x: points[i].x + (points[i + 1].x - points[i].x) * f, y: points[i].y + (points[i + 1].y - points[i].y) * f };
    }
    distance -= lengths[i];
  }
  return points[0];
}

export function initialState(puzzle) {
  const switches = Object.fromEntries(puzzle.network.nodes.filter(n => n.switch).map(n => [n.id, n.switch.initial || n.switch.branches[0]]));
  const state = { version: 1, puzzle: puzzle.id, groups: clone(puzzle.initial), switches, moves: 0, steps: 0, operations: 0, lastMove: null };
  assertState(puzzle, state);
  return state;
}

export function vehiclePositions(puzzle, state) {
  const positions = {};
  state.groups.forEach((group, groupIndex) => {
    let offset = 0;
    group.parts.forEach((part, partIndex) => {
      const stock = puzzle.stock[part.id];
      positions[part.id] = { ...part, groupIndex, partIndex, cells: group.cells.slice(offset, offset + stock.length) };
      offset += stock.length;
    });
  });
  return positions;
}

function nextCell(network, state, currentId, previousId) {
  const cell = network.cells[currentId];
  const sw = cell.node && network.nodes[cell.node].switch;
  if (sw) {
    const incoming = network.cells[previousId]?.edge;
    const branch = state.switches[cell.node];
    const outgoing = incoming === sw.stem ? branch : incoming === branch ? sw.stem : null;
    if (!outgoing) return { error: 'Cet aiguillage est orienté vers l’autre branche.' };
    return { cell: cell.neighbors.find(id => network.cells[id].edge === outgoing) };
  }
  const next = cell.neighbors.find(id => id !== previousId);
  if (next) {
    const target = network.cells[next];
    const turnout = target.node && network.nodes[target.node].switch;
    if (turnout && cell.edge !== turnout.stem && cell.edge !== state.switches[target.node]) return { error: 'Cet aiguillage est orienté vers l’autre branche.' };
  }
  return next ? { cell: next } : { error: 'Le convoi a atteint le bout de la voie.' };
}

function endStep(network, state, group, end) {
  return end === 1 ? nextCell(network, state, group.cells.at(-1), group.cells.at(-2)) : nextCell(network, state, group.cells[0], group.cells[1]);
}

export function switchBlocked(puzzle, state, nodeId) {
  const cell = nodeCell(nodeId);
  // The actual junction must be clear. A vehicle cannot straddle it without
  // occupying it because every vehicle occupies a contiguous path.
  return state.groups.some(group => group.cells.includes(cell));
}

function reverseGroup(group) {
  return { parts: group.parts.toReversed().map(part => ({ ...part, reversed: !part.reversed })), cells: group.cells.toReversed() };
}

export function availableCouplings(puzzle, state, engine) {
  const network = puzzle.graph;
  const index = state.groups.findIndex(g => g.parts.some(p => p.id === engine));
  if (index < 0 || puzzle.stock[engine]?.kind !== 'engine') return [];
  const group = state.groups[index], candidates = [];
  for (const end of [-1, 1]) {
    const next = endStep(network, state, group, end).cell;
    if (!next) continue;
    state.groups.forEach((other, otherIndex) => {
      if (otherIndex === index) return;
      const otherEnd = other.cells[0] === next ? -1 : other.cells.at(-1) === next ? 1 : 0;
      if (!otherEnd) return;
      const reciprocal = endStep(network, state, other, otherEnd).cell;
      const sourceEnd = end === 1 ? group.cells.at(-1) : group.cells[0];
      if (reciprocal === sourceEnd) candidates.push({ end, otherIndex, otherEnd, vehicle: otherEnd === -1 ? other.parts[0].id : other.parts.at(-1).id });
    });
  }
  return candidates;
}

export function applyAction(puzzle, original, action) {
  const fail = (reason) => ({ ok: false, state: original, reason });
  if (action.type === 'stop') return { ok: true, state: { ...original, lastMove: null } };
  const state = clone(original);
  if (action.type === 'switch') {
    const sw = puzzle.graph.nodes[action.node]?.switch;
    if (!sw) return fail('Aiguillage inconnu.');
    if (switchBlocked(puzzle, state, action.node)) return fail('Dégagez l’aiguillage avant de le changer.');
    state.switches[action.node] = sw.branches.find(id => id !== state.switches[action.node]);
    state.operations++;
    state.lastMove = null;
    return { ok: true, state };
  }
  const groupIndex = state.groups.findIndex(g => g.parts.some(p => p.id === action.engine));
  if (groupIndex < 0 || puzzle.stock[action.engine]?.kind !== 'engine') return fail('Seule une locomotive peut déplacer un convoi.');
  const group = state.groups[groupIndex];
  if (action.type === 'move') {
    if (action.direction !== 1 && action.direction !== -1) return fail('Sens de marche invalide.');
    const part = group.parts.find(p => p.id === action.engine);
    const end = action.direction * (part.reversed ? -1 : 1);
    const next = endStep(puzzle.graph, state, group, end);
    if (!next.cell) return fail(next.error);
    const occupied = new Set(state.groups.flatMap(g => g.cells));
    const vacated = end === 1 ? group.cells[0] : group.cells.at(-1);
    if (occupied.has(next.cell) && next.cell !== vacated) return fail('Un véhicule bloque la voie. Attelez-le pour le déplacer.');
    const movedCells = end === 1 ? [...group.cells.slice(1), next.cell] : [next.cell, ...group.cells.slice(0, -1)];
    let offset = 0;
    for (const vehicle of group.parts) {
      const stock = puzzle.stock[vehicle.id];
      for (const cellId of movedCells.slice(offset, offset + stock.length)) {
        const allowed = puzzle.graph.cells[cellId].allowed;
        if (allowed && !allowed.includes(stock.kind)) return fail('Le pont est trop bas pour les wagons. Seule la locomotive peut passer.');
      }
      offset += stock.length;
    }
    group.cells = movedCells;
    const key = `${action.engine}:${action.direction}`;
    if (state.lastMove !== key) state.moves++;
    state.lastMove = key;
    state.steps++;
    return { ok: true, state };
  }
  if (action.type === 'couple') {
    const coupling = availableCouplings(puzzle, state, action.engine).find(c => action.end == null || c.end === action.end);
    if (!coupling) return fail('Rapprochez les véhicules jusqu’au contact avant de les atteler.');
    const a = coupling.end === 1 ? group : reverseGroup(group);
    const b = coupling.otherEnd === -1 ? state.groups[coupling.otherIndex] : reverseGroup(state.groups[coupling.otherIndex]);
    state.groups = state.groups.filter((_, i) => i !== groupIndex && i !== coupling.otherIndex);
    state.groups.push({ parts: [...a.parts, ...b.parts], cells: [...a.cells, ...b.cells] });
  } else if (action.type === 'uncouple') {
    const at = action.at;
    if (!Number.isInteger(at) || at < 1 || at >= group.parts.length) return fail('Choisissez un attelage entre deux véhicules.');
    const length = group.parts.slice(0, at).reduce((sum, p) => sum + puzzle.stock[p.id].length, 0);
    state.groups.splice(groupIndex, 1,
      { parts: group.parts.slice(0, at), cells: group.cells.slice(0, length) },
      { parts: group.parts.slice(at), cells: group.cells.slice(length) });
  } else return fail('Action inconnue.');
  state.operations++;
  state.lastMove = null;
  return { ok: true, state };
}

export function goalStatus(puzzle, state) {
  const positions = vehiclePositions(puzzle, state);
  return puzzle.goals.map(goal => {
    let done = false;
    if (goal.type === 'position') {
      const actual = positions[goal.vehicle]?.cells || [];
      done = actual.length === goal.cells.length && (actual.every((id, i) => id === goal.cells[i]) || actual.toReversed().every((id, i) => id === goal.cells[i]));
    } else if (goal.type === 'trainOnEdge') {
      const group = state.groups[positions[goal.engine]?.groupIndex];
      if (group) {
        const ids = group.parts.map(p => p.id);
        const formation = ids.join(',') === goal.order.join(',') || ids.toReversed().join(',') === goal.order.join(',');
        const onEdge = group.cells.every(id => puzzle.graph.cells[id].edge === goal.edge);
        const first = puzzle.graph.cells[group.cells[0]]?.index;
        const last = puzzle.graph.cells[group.cells.at(-1)]?.index;
        const enginePart = positions[goal.engine].partIndex;
        const isAtMax = (last > first && enginePart === group.parts.length - 1) || (first > last && enginePart === 0);
        const isAtMin = (last > first && enginePart === 0) || (first > last && enginePart === group.parts.length - 1);
        done = formation && onEdge && (goal.engineAt === 'to' ? isAtMax : isAtMin);
      }
    }
    return { ...goal, done };
  });
}

export function isSolved(puzzle, state) {
  return goalStatus(puzzle, state).every(goal => goal.done);
}

export function assertState(puzzle, state) {
  if (state.version !== 1 || state.puzzle !== puzzle.id || !Array.isArray(state.groups)) throw Error('Sauvegarde incompatible.');
  if (![state.moves, state.steps, state.operations].every(n => Number.isSafeInteger(n) && n >= 0)) throw Error('Compteurs invalides.');
  const seenCells = new Set(), seenStock = new Set();
  for (const node of puzzle.network.nodes.filter(n => n.switch)) if (!node.switch.branches.includes(state.switches[node.id])) throw Error('Position d’aiguillage invalide.');
  for (const group of state.groups) {
    const length = group.parts.reduce((sum, part) => {
      if (!puzzle.stock[part.id] || seenStock.has(part.id) || typeof part.reversed !== 'boolean') throw Error('Véhicule invalide.');
      seenStock.add(part.id);
      return sum + puzzle.stock[part.id].length;
    }, 0);
    if (!group.parts.length || group.cells.length !== length) throw Error('Longueur de convoi invalide.');
    group.cells.forEach((id, i) => {
      const cell = puzzle.graph.cells[id];
      if (!cell || seenCells.has(id)) throw Error('Collision ou voie inconnue.');
      seenCells.add(id);
      if (i && !cell.neighbors.includes(group.cells[i - 1])) throw Error('Convoi discontinu.');
      if (i > 0 && i < group.cells.length - 1 && cell.node && puzzle.graph.nodes[cell.node].switch) {
        const sw = puzzle.graph.nodes[cell.node].switch;
        const edges = [puzzle.graph.cells[group.cells[i - 1]].edge, puzzle.graph.cells[group.cells[i + 1]].edge];
        if (!edges.includes(sw.stem) || !edges.includes(state.switches[cell.node])) throw Error('Convoi sur un aiguillage incompatible.');
      }
    });
  }
  if (seenStock.size !== Object.keys(puzzle.stock).length) throw Error('Véhicule manquant.');
  for (const [id, position] of Object.entries(vehiclePositions(puzzle, state))) for (const cellId of position.cells) {
    const allowed = puzzle.graph.cells[cellId].allowed;
    if (allowed && !allowed.includes(puzzle.stock[id].kind)) throw Error('Véhicule sur une voie interdite.');
  }
  return true;
}
