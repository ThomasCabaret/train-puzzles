// A train can meet its rear at a turnout only if it can get back there
// without reversing while its length still covers the route just travelled.
// Use the full train length to screen layouts conservatively.
export function hasShortTurnoutLoop(grid) {
  const trainLength = grid.stock.slice(1).reduce((length, vehicle) => length + vehicle.length, 0);
  for (const [first, turnout] of grid.turnoutAt) {
    let frontier = [first];
    const seen = new Set(frontier);
    for (let distance = 1; distance <= trainLength && frontier.length; distance++) {
      if (frontier.some(cell => grid.turnoutAt.get(-cell) === turnout)) return true;
      const next = new Set();
      for (const cell of frontier) for (const exit of grid.exits.get(cell)) {
        if (!seen.has(exit.cell)) next.add(exit.cell);
      }
      next.forEach(cell => seen.add(cell));
      frontier = [...next];
    }
  }
  return false;
}
