import { boardGeometry, cubic, fitLength, lengthsAlong, point as p } from './rail-geometry.js';

const lengthOf = points => lengthsAlong(points).at(-1);
const offset = (point, vector, distance) => p(point.x + vector.x * distance, point.y + vector.y * distance);
const tail = (joint, vector, length) => [joint, offset(joint, vector, length)];

function quarterSiding(joint, horizontal, vertical, length, radius = .26) {
  const to = (x, y) => p(joint.x + horizontal * x, joint.y + vertical * y);
  const handle = .55228475 * radius;
  const curve = cubic(joint, to(handle, 0), to(radius, radius - handle), to(radius, radius));
  return [...curve, to(radius, radius + length - lengthOf(curve))];
}

const curveSamples = [0, .0001, ...Array.from({ length: 127 }, (_, i) => (i + 1) / 128), .9999, 1];
const curveWeights = curveSamples.map(t => [1, 7, 21, 35, 35, 21, 7, 1]
  .map((binomial, i) => binomial * t ** i * (1 - t) ** (7 - i)));

function turningTriangle(length) {
  const j = p(0, 0), outwardY = -.57, outwardX = Math.sqrt(1 - outwardY ** 2);
  const throat = p(0, .046);
  const arm = (side, size) => {
    const shape = [j, ...cubic(throat, p(0, .19), p(side * (.66 - .29 * outwardX), .68 - .29 * outwardY), p(side * .66, .68))];
    const scale = size / lengthOf(shape);
    return shape.map(q => p(q.x * scale, q.y * scale));
  };
  const left = arm(-1, length.left), right = arm(1, length.right);
  const k = left.at(-1), m = right.at(-1);
  const alongK = p(outwardX, -outwardY), alongM = p(-outwardX, -outwardY);
  const cross = fitLength(length.cross, depth => {
    const bottom = Math.max(k.y, m.y) + depth;
    // Two tangent handles at each end give the liaison zero curvature at
    // the points. The two middle handles set the broad, continuous bend.
    const controls = [k, offset(k, alongK, .27), offset(k, alongK, .49), p(k.x + .12, bottom),
      p(m.x - .12, bottom), offset(m, alongM, .49), offset(m, alongM, .27), m];
    return curveWeights.map(weights => controls.reduce((sum, point, i) =>
      p(sum.x + weights[i] * point.x, sum.y + weights[i] * point.y), p(0, 0)));
  }, 0, 4);
  return {
    entry: [p(0, -length.entry), j], left, cross, right: right.toReversed(),
    west: tail(k, p(-alongK.x, -alongK.y), length.west),
    east: tail(m, p(-alongM.x, -alongM.y), length.east)
  };
}

function throughLine(length, reversing) {
  if (!length.middle) {
    const k = p(0, 0);
    return { entry: [p(-length.entry, 0), k], exit: [k, p(length.exit, 0)],
      east: quarterSiding(k, -1, 1, length.east) };
  }
  const j = p(reversing ? length.middle : 0, 0);
  const k = p(reversing ? 0 : length.middle, 0);
  const link = [j, k];
  if (!reversing) return {
    entry: [p(-length.entry, 0), j], middle: link, exit: [k, p(k.x + length.exit, 0)],
    west: quarterSiding(j, 1, -1, length.west), east: quarterSiding(k, -1, 1, length.east)
  };
  function ramp(joint, sign, size) {
    const to = (x, y) => p(joint.x + sign * x, joint.y + sign * y);
    const curve = [joint, ...cubic(to(.044, 0), to(.24, 0), to(.39, 1.22), to(1.39, 1.22))];
    return [...curve, to(1.39 + size - lengthOf(curve), 1.22)];
  }
  return {
    entry: ramp(j, -1, length.entry).toReversed(), middle: link, exit: ramp(k, 1, length.exit),
    west: tail(j, p(1, 0), length.west), east: tail(k, p(-1, 0), length.east)
  };
}

export function formationDrawing(puzzle, portrait = false) {
  const length = Object.fromEntries(puzzle.definition.segments.map(s => [s.id, s.length]));
  const turn = !length.exit;
  const reversing = puzzle.family === 'rebroussements';
  const tracks = turn ? turningTriangle(length) : throughLine(length, reversing);
  const upright = turn ? { entry: [83, 0], left: [-58, 12], right: [68, 3], cross: [0, 30], west: [-45, 0], east: [54, -32] } :
    { entry: [66, 0], exit: [67, 0], west: [43, -21], east: [-45, -19], middle: reversing ? [-78, 0] : [68, 0] };
  const horizontal = turn ? { entry: [0, -26], left: [21, -28], right: [28, 31], cross: [-102, 3], west: [-15, -28], east: [13, 30] } :
    { entry: [0, -25], exit: [0, 26], west: [0, -26], east: [0, 27], middle: [0, 26] };
  const rotate = (turn && !portrait) || (!turn && portrait);
  const oriented = Object.fromEntries(Object.entries(tracks).map(([id, points]) => [id, rotate ? points.map(q => p(-q.y, q.x)) : points]));
  const drawing = boardGeometry(oriented, p(0, 0), [], { labelOffsets: portrait ? upright : horizontal });
  const all = Object.values(drawing.tracks).flat();
  const minX = Math.min(...all.map(q => q.x)) - 130, maxX = Math.max(...all.map(q => q.x)) + 130;
  const minY = Math.min(...all.map(q => q.y)) - 62, maxY = Math.max(...all.map(q => q.y)) + 62;
  drawing.viewBox = [minX, minY, maxX - minX, maxY - minY];
  return drawing;
}
