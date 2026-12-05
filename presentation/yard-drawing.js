import { boardGeometry, cubic, fitLength, lengthsAlong, point as p } from './rail-geometry.js';

const lengthOf = points => lengthsAlong(points).at(-1);
const kappa = .55228475;

function headshunt(origin, horizontal, vertical, length) {
  const radius = .28;
  const at = (x, y) => p(origin.x + horizontal * x, origin.y + vertical * y);
  const bend = cubic(origin, at(radius * kappa, 0), at(radius, radius * (1 - kappa)), at(radius, radius));
  return [...bend, at(radius, radius + length - lengthOf(bend))];
}

export function drawYard(puzzle, portrait = false) {
  const lengths = Object.fromEntries(puzzle.definition.segments.map(segment => [segment.id, segment.length]));
  const west = p(0, 0), north = p(lengths.upperWest, 0), east = p(north.x + lengths.upperEast, 0);
  const radius = .30, foot = .39;
  const drop = cubic(west, p(radius * kappa, 0), p(radius, radius * (1 - kappa)), p(radius, radius));
  const lowerWest = fitLength(lengths.lowerWest, depth => [
    ...drop,
    ...cubic(p(radius, depth - foot), p(radius, depth - foot * (1 - kappa)),
      p(radius + foot * (1 - kappa), depth), p(radius + foot, depth)),
    p(north.x, depth)
  ], .8, lengths.lowerWest);
  const south = lowerWest.at(-1);
  return boardGeometry({
    west: [p(-lengths.west, 0), west],
    east: [east, p(east.x + lengths.east, 0)],
    upperWest: [west, north], upperEast: [north, east],
    lowerWest, lowerEast: lowerWest.toReversed().map(q => p(east.x - q.x, q.y)),
    north: headshunt(north, 1, -1, lengths.north),
    south: headshunt(south, -1, 1, lengths.south)
  }, p(182, 191), [0, -25, 570, 525], {
    labelOffsets: portrait ? {
      west: [0, -28], east: [-6, -30], upperWest: [-37, 43], upperEast: [46, 67],
      lowerWest: [-67, 25], lowerEast: [78, 42], north: [-73, -12], south: [71, 0]
    } : {
      west: [-12, -30], east: [8, -31], upperWest: [-58, 43], upperEast: [73, 55],
      lowerWest: [-86, 15], lowerEast: [85, 23], north: [-82, -10], south: [83, 8]
    }
  });
}
