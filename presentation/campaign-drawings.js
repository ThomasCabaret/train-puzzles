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
  'grand-evitement': passingLoop(2, 2, 3, 5)
};
