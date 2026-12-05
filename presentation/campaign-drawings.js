import { boardGeometry, circularTrack, cubic, fitLength, lengthsAlong, point as p } from './rail-geometry.js';

function arc(x, y, radius, from, to) {
  const fractions = [0, .0001, ...Array.from({ length: 47 }, (_, i) => (i + 1) / 48), .9999, 1];
  return fractions.map(t => {
    const a = from + (to - from) * t;
    return p(x + radius * Math.cos(a), y + radius * Math.sin(a));
  });
}

function passingLoop(left, right, width, lowerLength) {
  const corner = width === 1 ? .2 : .26;
  const entry = arc(0, corner, corner, -Math.PI / 2, 0);
  const mirror = entry.toReversed().map(({ x, y }) => p(width - x, y));
  const lower = fitLength(lowerLength, depth => [
    ...entry,
    ...arc(width / 2, corner + depth, width / 2 - corner, Math.PI, 0),
    ...mirror
  ], .03, lowerLength / 2);
  return boardGeometry({
    left: [p(0, 0), p(-left, 0)],
    right: [p(width, 0), p(width + right, 0)],
    upper: [p(0, 0), p(width, 0)], lower
  }, p(160, 83), [0, 0, width === 1 ? 440 : 510, 245], {
    junctionAngles: { J: 0, K: 0 },
    labelOffsets: { left: [width === 1 ? -42 : 0, 31], right: [width === 1 ? 14 : 0, 31],
      upper: [0, -30], lower: [0, 31] }
  });
}

const bridgeBase = fitLength(3, reach => [
  ...cubic(p(0, 0), p(.36, 0), p(.46, 1.05), p(1.2, 1.05)), p(reach, 1.05)
], 1.5, 3);

function curvedSiding(x, direction, side, length) {
  const radius = .28;
  const curve = arc(0, radius, radius, -Math.PI / 2, 0);
  const depth = radius + length - lengthsAlong(curve).at(-1);
  return [...curve, p(radius, depth)].map(point => p(x + direction * point.x, side * point.y));
}

const advance = (point, direction, distance) => p(point.x + direction.x * distance, point.y + direction.y * distance);
const reflect = ({ x, y }) => p(-x, y);
const continueCurve = (first, second) => [...first, ...second.slice(1)];
const siding = (joint, direction, length) => [joint, advance(joint, direction, length)];

function compactTriangle(through) {
  const k = p(0, 0), towardCenter = p(.6, .8);
  const short = (joint, direction) => cubic(k, p(0, .22), advance(joint, direction, .36), joint);
  const west = fitLength(1, y => short(p(-.60, y), towardCenter), .35, 1);
  const knee = west.at(-1), m = reflect(knee);
  const stem = through ? p(.8, -.6) : towardCenter;
  const jk = through ? fitLength(1, x => short(p(-x, knee.y), stem), .52, 1.1) : west;
  const j = jk.at(-1);
  const inward = through ? p(-stem.x, -stem.y) : stem;
  const lower = fitLength(3, depth => {
    const bottom = p((j.x + m.x) / 2, knee.y + depth);
    return continueCurve(
      cubic(j, advance(j, inward, .29), p(bottom.x - .66, bottom.y), bottom),
      cubic(bottom, p(bottom.x + .65, bottom.y), advance(m, reflect(towardCenter), .49), m)
    );
  }, .45, 2);
  return boardGeometry({
    jk: jk.toReversed(), km: west.map(reflect), mj: lower.toReversed(),
    a: siding(j, through ? inward : p(-stem.x, -stem.y), through ? 2 : 3),
    b: [k, p(0, -1)], c: siding(m, p(.6, -.8), 3)
  }, p(231, 173), [0, 0, 462, 328], {
    labelOffsets: { jk: [-56, 1], km: [57, 0], mj: [0, 27], a: [-56, through ? -10 : 7], b: [0, -42], c: [73, -13] }
  });
}

function longTriangle() {
  const inward = p(.6, .8);
  const jk = fitLength(1, width => {
    const j = p(-width, 0), k = reflect(j);
    return cubic(j, advance(j, inward, .38), advance(k, reflect(inward), .38), k);
  }, .23, .6);
  const j = jk[0], k = jk.at(-1);
  const side = fitLength(4, depth => {
    const middle = p(-1.23, depth * .47), m = p(0, depth);
    return continueCurve(
      cubic(j, advance(j, inward, .5), p(middle.x, middle.y - .56), middle),
      cubic(middle, p(middle.x, middle.y + .68), p(0, depth - .62), m)
    );
  }, 2, 4);
  const m = side.at(-1);
  return boardGeometry({
    jk, km: side.map(reflect), mj: side.toReversed(),
    a: siding(j, p(-.6, -.8), 2), b: siding(k, p(.6, -.8), 1),
    c: [m, p(m.x, m.y + 1)]
  }, p(216, 129), [0, 0, 432, 429], {
    labelOffsets: { jk: [0, -62], km: [68, 0], mj: [-68, 0], a: [-25, -56], b: [40, -51], c: [80, 1] }
  });
}

export const campaignDrawings = {
  'petit-evitement': passingLoop(1, 2, 1, 4),
  'pont-trois-wagons': boardGeometry({
    base: bridgeBase,
    left: circularTrack(8, 0, 4),
    bridge: circularTrack(8, 4, 1),
    right: circularTrack(8, 5, 3)
  }, p(185, 202), [0, -13, 465, 328], {
    junctionAngles: { J: 0 },
    labelOffsets: { base: [60, 30], bridge: [38, -54], left: [-67, 0], right: [72, 0] }
  }),
  'tiroirs-decales': boardGeometry({
    middle: [p(0, 0), p(1, 0)],
    a: [p(0, 0), p(-2, 0)],
    b: curvedSiding(0, 1, -1, 2),
    c: [p(1, 0), p(4, 0)],
    d: curvedSiding(1, -1, 1, 3)
  }, p(205, 157), [0, 0, 500, 355], {
    junctionAngles: { J: 0, K: 0 },
    labelOffsets: { middle: [72, -43], a: [0, 29], b: [-67, 0], c: [13, 30], d: [72, 0] }
  }),
  'grand-evitement': passingLoop(2, 2, 3, 5),
  'tiroirs-en-chaine': boardGeometry({
    west: [p(0, 0), p(1, 0)], east: [p(1, 0), p(2, 0)],
    a: [p(0, 0), p(-2, 0)], b: curvedSiding(0, 1, -1, 2),
    c: curvedSiding(1, 1, -1, 3), d: curvedSiding(2, -1, 1, 2),
    e: [p(2, 0), p(4, 0)]
  }, p(183, 197), [0, 0, 552, 337], {
    labelOffsets: { west: [0, 48], east: [64, -31], a: [-18, 30], b: [-67, 0], c: [67, 0], d: [70, 12], e: [6, 31] }
  }),
  'triangle-rebroussement': compactTriangle(true),
  'triangle-compact': compactTriangle(false),
  'triangle-deux-wagons': longTriangle()
};
