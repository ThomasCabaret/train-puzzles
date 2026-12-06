import { boardGeometry, cubic, fitLength, lengthsAlong, point as p, railUnit } from './rail-geometry.js';

const advance = (point, direction, distance) => p(point.x + direction.x * distance, point.y + direction.y * distance);
const reflect = ({ x, y }) => p(-x, y);
const direction = (x, y) => p(x / Math.hypot(x, y), y / Math.hypot(x, y));
const east = p(1, 0), west = p(-1, 0), north = p(0, -1), south = p(0, 1);
const garage = (joint, vector, length) => [joint, advance(joint, vector, length)];

function span(a, b, awayA, awayB, handleA, handleB) {
  // Give both routes a common tangent through the switch tie before they diverge.
  const first = advance(a, awayA, .026), last = advance(b, awayB, .026);
  return [a, ...cubic(first, advance(first, awayA, handleA), advance(last, awayB, handleB), last), b];
}

function through(a, middle, b, start, tangent, end, handles) {
  return [
    ...span(a, middle, start, p(-tangent.x, -tangent.y), handles[0], handles[1]),
    ...span(middle, b, tangent, end, handles[2], handles[3]).slice(1)
  ];
}

function build(tracks, labelOffsets) {
  const points = Object.values(tracks).flat();
  const xs = points.map(point => point.x * railUnit), ys = points.map(point => point.y * railUnit);
  const left = Math.min(...xs) - 74, top = Math.min(...ys) - 40;
  return boardGeometry(tracks, p(0, 0), [left, top, Math.max(...xs) - left + 74, Math.max(...ys) - top + 44], { labelOffsets });
}

function turnaroundDiamond() {
  const lower = p(0, .66);
  const toLower = fitLength(1, width => span(p(width, 0), lower, direction(-4, 3), north, .27, .32), .25, .95);
  const right = toLower[0], left = reflect(right);
  const toTop = fitLength(1, height => span(right, p(0, -height), direction(-4, 3), east, .27, .27), .22, 1.1);
  const top = toTop.at(-1);
  const corner = cubic(top, advance(top, west, .26), p(-.47, top.y - .24), p(-.47, top.y - .50));
  const garageTip = p(-.47, corner.at(-1).y - (3 - lengthsAlong(corner).at(-1)));
  return build({
    v1: toTop.toReversed(), v2: toTop.toReversed().map(reflect),
    v3: toLower, v4: toLower.map(reflect),
    v5: [...corner, garageTip], v6: garage(right, direction(4, -3), 1),
    v7: garage(left, direction(-4, -3), 2), v8: garage(lower, south, 4)
  }, {
    v1: [56, -44], v2: [-103, 31], v3: [82, 26], v4: [-81, 31],
    v5: [-74, 0], v6: [93, -16], v7: [-83, 19], v8: [83, 0]
  });
}

function fourGarages() {
  const right = p(.56, 0), left = reflect(right), bottom = p(.99, 1.52);
  const upper = fitLength(1, height => span(p(0, -height), right, south, west, .11, .29), .35, 1);
  const top = upper[0];
  const lowerRight = fitLength(2, detour => through(right, p(bottom.x + detour, .76), bottom, west,
    south, north, [.40, .24, .26, .31]), -.25, .70);
  const lowerLeft = fitLength(3, reach => through(left, p(-reach, .86), bottom, east,
    direction(1, 3), north, [.25, .28, .36, .44]), .55, 1.50);
  return build({
    v1: upper, v2: upper.map(reflect), v3: lowerRight, v4: lowerLeft,
    v5: garage(top, north, 3), v6: garage(right, east, 2), v7: garage(left, west, 1), v8: garage(bottom, south, 1)
  }, {
    v1: [68, -43], v2: [-73, -18], v3: [72, 12], v4: [-100, 4],
    v5: [82, 0], v6: [10, -22], v7: [-14, 24], v8: [67, 8]
  });
}

function threeHeadshunts() {
  const directions = [north, p(Math.sqrt(3) / 2, .5), p(-Math.sqrt(3) / 2, .5)];
  const outward = (i, radius) => advance(p(0, 0), directions[i], radius);
  const inward = i => p(-directions[i].x, -directions[i].y);
  const side = (i, j, radius) => span(outward(i, radius), outward(j, radius), inward(i), inward(j), .24, .24);
  const v1 = fitLength(3, radius => side(0, 1, radius), 1.5, 2);
  const radius = -v1[0].y;
  return build({
    v1, v2: side(0, 2, radius), v3: side(1, 2, radius),
    v4: garage(outward(0, radius), directions[0], 1),
    v5: garage(outward(1, radius), directions[1], 2),
    v6: garage(outward(2, radius), directions[2], 2)
  }, {
    v1: [99, -13], v2: [-64, -10], v3: [0, 30], v4: [65, 0], v5: [20, 33], v6: [-20, 33]
  });
}

function tangentArc(origin, angle, length, bend, arcLength) {
  const lead = .028, radius = arcLength / bend;
  const points = [origin, ...Array.from({ length: 65 }, (_, i) => {
    const tangent = angle + bend * i / 64;
    return p(origin.x + lead * Math.cos(angle) + radius * (Math.sin(tangent) - Math.sin(angle)),
      origin.y + lead * Math.sin(angle) - radius * (Math.cos(tangent) - Math.cos(angle)));
  })];
  const end = points.at(-1), tangent = angle + bend;
  return [...points, advance(end, p(Math.cos(tangent), Math.sin(tangent)), length - lengthsAlong(points).at(-1))];
}

function singleY() {
  const j = p(0, 0), bend = 1.48;
  return build({ v1: garage(j, west, 3), v2: tangentArc(j, 0, 3, bend, .23), v3: tangentArc(j, 0, 4, -bend, .23) }, {
    v1: [-13, -26], v2: [88, 0], v3: [89, 0]
  });
}

function centralTrack() {
  const j = p(0, 0), k = p(3, 0), turn = Math.PI / 2, arc = .20 * turn;
  return build({
    v1: [j, k], v2: garage(j, west, 2), v3: tangentArc(j, 0, 2, -turn, arc),
    v4: garage(k, east, 3), v5: tangentArc(k, Math.PI, 4, turn, arc)
  }, {
    v1: [0, 29], v2: [-9, 26], v3: [-64, 0], v4: [7, 27], v5: [90, 0]
  });
}

function fiveHeadshunts() {
  const j = p(0, 0), bend = 1.48;
  const v1 = tangentArc(j, 0, 1, bend, .23), v2 = tangentArc(j, 0, 1, -bend, .23);
  const k = v1.at(-1), m = v2.at(-1);
  return build({
    v1, v2, v3: garage(j, west, 2), v4: garage(k, p(Math.cos(bend), Math.sin(bend)), 2),
    v5: tangentArc(k, Math.PI + bend, 3, -bend, .23),
    v6: garage(m, p(Math.cos(bend), -Math.sin(bend)), 3),
    v7: tangentArc(m, Math.PI - bend, 3, -bend, .23)
  }, {
    v1: [84, 0], v2: [57, -1], v3: [-10, -20], v4: [64, 0],
    v5: [0, 29], v6: [52, 0], v7: [0, -29]
  });
}

export function fittedSpan(from, to, controls) {
  const weights = [1, 5, 10, 10, 5, 1];
  const curve = Array.from({ length: 34 }, (_, sample) => {
    const t = sample / 33;
    return controls.reduce((point, [x, y], i) => {
      const weight = weights[i] * t ** i * (1 - t) ** (5 - i);
      return p(point.x + weight * x, point.y + weight * y);
    }, p(0, 0));
  });
  return [from, ...curve, to];
}

function sharedLoops() {
  // The fitted curves keep both loops planar at the common rail scale.
  const j = p(0, 0), k = p(1.66780040, -.09442750), m = p(-.24716327, -.94393302), n = p(.85903836, .44991229);
  const v1 = fittedSpan(j, k, [[.01277668, .02378564], [.25107191, .46740678], [.47329956, -.652539864102],
    [.97870398, -.83689007], [1.20302271, .18686383], [1.64470142, -.08044761]]);
  const v2 = fittedSpan(j, m, [[-.01277668, -.02378564], [-.14142575, -.26328454], [-.218708717664, -.40450795],
    [-.27672910, -.61665025], [-.27987402, -.66558923], [-.25031461, -.91711756]]);
  const v3 = fittedSpan(j, n, [[.01277668, .02378564], [.11826140, .22016075], [.26313147, .228733303319],
    [.42085303, .37971112], [.61548343, .33969919], [.83443971, .43878095]]);
  const v4 = fittedSpan(k, m, [[1.69089937, -.10840739], [2.63694702, -.68097145], [2.617783735153, -1.65017322],
    [1.83657695, -1.68390136], [-.34704181, -.09404199], [-.25031461, -.91711756]]);
  const v5 = fittedSpan(k, n, [[1.64470142, -.08044761], [1.46882296, .02599701], [1.44075254, .187528704404],
    [1.15630377, .15266617], [1.00602363, .51642584], [.88363700, .46104363]]);
  const outgoing = (joint, curve) => p(joint.x - curve.at(-2).x, joint.y - curve.at(-2).y);
  const spur = outgoing(n, v3), short = outgoing(m, v2);
  return build({
    v1, v2, v3, v4, v5, v6: garage(m, direction(short.x, short.y), 1),
    v7: tangentArc(n, Math.atan2(spur.y, spur.x), 4, -.52824660, .67)
  }, {
    v1: [164, -24], v2: [-61, 8], v3: [-44, 44], v4: [55, -47],
    v5: [36, 61], v6: [-56, -2], v7: [12, -28]
  });
}

export const generalPreviewDrawings = {
  'boucle-quatre-garages': fourGarages(),
  'triangle-trois-tiroirs': threeHeadshunts(),
  'losange-rebroussements': turnaroundDiamond(),
  'echange-sur-un-y': singleY(),
  'echange-voie-centrale': centralTrack(),
  'fourche-cinq-tiroirs': fiveHeadshunts(),
  'tri-entre-deux-boucles': sharedLoops()
};
