import { reverseGroup } from '../model/transitions.js';

import { atDistance, boardGeometry, cubic, fitLength, lengthsAlong, measureRail, railMark, point as p } from './rail-geometry.js';

export const stockDrawing = { bodyWidth: 11, outlineWidth: 15, bodyInset: 25, hookRadius: 5, hookStemInset: 19 };

// Port tangent directions are encoded by the endpoint control handles.
// Fitting the arc length leaves the endpoint directions intact.
const crossingCurve = cubic(p(0, 0), p(-.18, 0), p(-.32, -.18), p(-.38, -.46));
const crossingRemainder = 2 - lengthsAlong(crossingCurve).at(-1);
const crossingLead = fitLength(crossingRemainder, height => cubic(p(-.38, -.46), p(-.48, -.9266666667), p(-.54, -.1 - height), p(-.54, -.46 - height)), .6, 2);
const crossingWest = (length, offset = .41) => fitLength(length, reach => [
  ...cubic(p(0, 0), p(-.46, 0), p(-.94, offset), p(-1.4, offset)),
  p(-reach, offset)
], length - .5, length).toReversed();
const lead = [...crossingCurve, ...crossingLead.slice(1)];
const clearance = lead.at(-1);
export const crossingDrawing = boardGeometry({
  west: crossingWest(12, .32),
  east: [p(0, 0), p(16, 0)],
  lead,
  siding: [clearance, p(clearance.x, clearance.y - 3)]
}, p(720, 345), [0, -22, 1665, 460]);

export function drawCrossing(west, east, approach, garage) {
  const ramp = approach === 2 ? lead : fitLength(approach,
    h => cubic(p(0, 0), p(-.16, 0), p(-.48, -.19), p(-.48, -h)), .4, 1.5);
  const end = ramp.at(-1);
  const corner = garage > 3 ? cubic(end, p(end.x, end.y - .77),
    p(end.x + .58, end.y - 1.48), p(end.x + 1.35, end.y - 1.48)) : null;
  const top = corner?.at(-1);
  const siding = corner ? [...corner, p(top.x + garage - lengthsAlong(corner).at(-1), top.y)] :
    [end, p(end.x, end.y - garage)];
  return boardGeometry({
    west: crossingWest(west), east: [p(0, 0), p(east, 0)],
    lead: ramp, siding
  }, p(36 + west * 56, 315), [0, 5, 72 + (west + east) * 56, 384]);
}

const bridgeLeft = fitLength(5, radius => {
  const turns = [0, .0001, ...Array.from({ length: 127 }, (_, i) => (i + 1) / 128), .9999, 1];
  return turns.map(turn => p(-radius * Math.sin(Math.PI * turn), radius * (Math.cos(Math.PI * turn) - 1)));
}, 1.5, 1.7);
const bridgeTop = bridgeLeft.at(-1).y;
const bridgeTurn = cubic(p(0, 0), p(.23, 0), p(.28, -.24), p(.29, -.52));
const bridgeRight = fitLength(5, reach => {
  const outer = p(reach, -1.7);
  return [
    ...bridgeTurn,
    ...cubic(p(.29, -.52), p(.32, -1.36), p(reach, -1.16), outer).slice(1),
    ...cubic(outer, p(reach, -2.4), p(reach * .6 + .4, bridgeTop), p(1, bridgeTop)).slice(1)
  ];
}, 1.2, 5);
const bridgeMain = fitLength(10, reach => [
  ...cubic(p(0, 0), p(.42, 0), p(1.02, .75), p(1.48, .75)),
  p(reach, .75)
], 8, 10);
export const bridgeDrawing = boardGeometry({
  main: bridgeMain,
  left: bridgeLeft,
  bridge: [bridgeLeft.at(-1), p(1, bridgeTop)],
  right: bridgeRight.toReversed()
}, p(255, 290), [0, 58, 875, 326]);

const shoulder = 2.42;
const schoolArm = fitLength(3, height => cubic(p(-shoulder, 0), p(-shoulder + .38, 0), p(0, .48 - height), p(0, -height)), .5, 2.5);
const summit = schoolArm.at(-1);
const baseHalf = fitLength(3, depth => cubic(p(-shoulder, 0), p(-shoulder + .46, 0), p(-.6, depth), p(0, depth)), .2, 3);
const reflect = ({ x, y }) => p(-x, y);
const schoolTracks = {
  base: [...baseHalf, ...baseHalf.slice(0, -1).toReversed().map(reflect)],
  left: schoolArm,
  right: schoolArm.toReversed().map(reflect)
};
function schoolDrawing(west, east, north) {
  return boardGeometry({
    ...schoolTracks,
    west: [p(-shoulder - west, 0), p(-shoulder, 0)],
    east: [p(shoulder, 0), p(shoulder + east, 0)],
    north: [summit, p(0, summit.y - north)]
  }, p(485, 355), north === 1 ? [0, 115, 970, 400] : [0, -28, 970, 540]);
}
export const schoolYDrawing = schoolDrawing(6, 6, 1);
export const schoolTriangleDrawing = schoolDrawing(1, 3, 4);
const blue = '#7ba6cf', red = '#cf7d80';
export const stockStyle = {
  LA: { label: 'Locomotive A', mark: 'A', color: blue },
  A1: { label: 'Wagon A1', mark: 'A1', color: blue },
  A2: { label: 'Wagon A2', mark: 'A2', color: blue },
  A3: { label: 'Wagon A3', mark: 'A3', color: blue },
  LB: { label: 'Locomotive B', mark: 'B', color: red },
  B1: { label: 'Wagon B1', mark: 'B1', color: red },
  B2: { label: 'Wagon B2', mark: 'B2', color: red },
  B3: { label: 'Wagon B3', mark: 'B3', color: red },
  L: { label: 'Locomotive', mark: 'L', color: '#bdbdbd' },
  X: { label: 'Wagon bleu', mark: 'A', color: blue },
  Y: { label: 'Wagon rouge', mark: 'B', color: red }
};
export function onWalk(model, walk, distance, drawing = crossingDrawing) {
  let d = distance;
  for (let i = 0; i < walk.length; i++) {
    const step = walk[i], length = model.segmentById[step.segment].length;
    if (d <= length || i === walk.length - 1) {
      return atDistance(drawing.tracks[step.segment], (step.direction === 1 ? d : length - d) * drawing.unit);
    }
    d -= length;
  }
}
function strokeOnWalk(model, walk, start, end, drawing) {
  const points = [onWalk(model, walk, start, drawing)]; let prefix = 0;
  for (const step of walk) {
    const vertices = drawing.tracks[step.segment];
    const { distances, length } = measureRail(vertices);
    const metric = model.segmentById[step.segment].length;
    for (let i = 0; i < vertices.length; i++) {
      const index = step.direction === 1 ? i : vertices.length - 1 - i;
      const distance = step.direction === 1 ? distances[index] : length - distances[index];
      const progress = prefix + distance / drawing.unit;
      if (start < progress && progress < end) points.push(vertices[index]);
    }
    prefix += metric;
  }
  points.push(onWalk(model, walk, end, drawing)); return points;
}
function stockOnPath(model, members, path, q, id, drawing) {
  const paint = stockDrawing;
  const result = []; let prefix = 0;
  for (const member of members) {
    const v = model.stockById[member.vehicle], start = q + prefix;
    const full = strokeOnWalk(model, path, start, start + v.length, drawing);
    const length = measureRail(full).length;
    // Keep the shorter engine visibly elongated while leaving room for its hooks.
    const inset = Math.min(paint.bodyInset, length * .43);
    const points = slicePolyline(full, inset, length - inset);
    const center = railMark(full, length / 2);
    const units = Array.from({ length: v.length }, (_, i) => {
      const index = member.forward ? i : v.length - 1 - i;
      const mark = railMark(full, (index + .5) * drawing.unit);
      return { ...mark, angle: mark.angle + (member.forward ? 0 : 180) };
    });
    const heading = center.angle + (member.forward ? 0 : 180);
    const rear = onWalk(model, path, start, drawing), front = onWalk(model, path, start + v.length, drawing);
    const hooks = [];
    for (const [end, from, to] of [[member.forward ? 'rear' : 'front', 0, paint.hookStemInset], [member.forward ? 'front' : 'rear', length - paint.hookStemInset, length]]) {
      if (v[end].coupler) hooks.push({ end, points: slicePolyline(full, from, to), tip: end === (member.forward ? 'front' : 'rear') ? front : rear });
    }
    result.push({ id: member.vehicle, group: id, points, hooks, center, heading, units, front: member.forward ? front : rear, rear: member.forward ? rear : front, engine: v.powered, color: (drawing.stockStyle || stockStyle)[member.vehicle]?.color || '#c5d3c5' });
    prefix += v.length;
  }
  return result;
}
function slicePolyline(points, from, to) {
  const measure = measureRail(points);
  return [atDistance(points, from, measure), ...points.filter((_, i) => from < measure.distances[i] && measure.distances[i] < to), atDistance(points, to, measure)];
}
export function scene(logical, placement, drawing = crossingDrawing) {
  return [...logical.groups.values()].flatMap(g => stockOnPath(logical.model, g.members, g.path, placement[g.id], g.id, drawing));
}
export function animationScene(leg, fraction, drawing = crossingDrawing) {
  const { action, relation, from, to } = leg, original = from.logical.groups.get(action.group);
  const actor = action.direction === 1 ? original : reverseGroup(original);
  const start = relation.sign * from.placement[action.group] + relation.sourceOffset;
  const end = to.placement[action.group] + relation.targetOffset;
  const others = scene(from.logical, from.placement, drawing).filter(v => v.group !== action.group);
  return [...others, ...stockOnPath(from.logical.model, actor.members, action.walk, start + (end - start) * fraction, action.group, drawing)];
}
