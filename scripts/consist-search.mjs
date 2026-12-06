/** A paid step starts moving a different coupled block. Individual drives
 * and reversals of the same block are free until another block moves. */
export function shortestConsistRoute(grid, initial, goal, { limit = Infinity, allows = () => true } = {}) {
  const initialNode = { state: initial, active: 0, parent: null, turn: null, steps: 0 };
  const keyOf = ({ state, active }) => String.fromCharCode(active) + state.key;
  const seen = new Map([[keyOf(initialNode), initialNode]]);
  let frontier = [initialNode];
  while (frontier.length) {
    const next = [];
    for (const node of frontier) {
      if (seen.get(keyOf(node)) !== node) continue;
      if (seen.size > limit) return { status: 'limit', expanded: seen.size };
      if (goal(node.state)) {
        const trace = [];
        for (let cursor = node; cursor.turn; cursor = cursor.parent) trace.push(cursor.turn);
        return { status: 'solved', moves: node.steps, expanded: seen.size, steps: trace.reverse() };
      }
      const offer = (turn, active, cost) => {
        const candidate = { state: turn.state, active, parent: node, turn, steps: node.steps + cost };
        const key = keyOf(candidate);
        if (seen.get(key)?.steps <= candidate.steps) return;
        seen.set(key, candidate);
        (cost ? next : frontier).push(candidate);
      };
      for (const turn of grid.couplings(node.state)) offer(turn, node.active, 0);
      for (const turn of grid.moves(node.state)) {
        if (!allows(turn)) continue;
        const active = turn.actor.members.reduce((mask, id) => mask | 1 << (Math.abs(id) - 1), 0);
        offer(turn, active, Number(active !== node.active));
      }
    }
    frontier = next;
  }
  return { status: 'exhausted', expanded: seen.size };
}
