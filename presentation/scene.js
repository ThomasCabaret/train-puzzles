import { reverseGroup } from '../model/transitions.js';

import { atDistance, boardGeometry, circularTrack, cubic, fitLength, lengthsAlong, measureRail, projectRail, railMark, point as p } from './rail-geometry.js';
import { campaignDrawings } from './campaign-drawings.js';
import { formationDrawing } from './formation-drawings.js';
import { drawYard } from './yard-drawing.js';
import { generalPreviewDrawings } from './general-preview-drawings.js';
import { consistPreviewDrawings } from './consist-preview-drawings.js';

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

const bridgeMain = fitLength(10, reach => [
  ...cubic(p(0, 0), p(.36, 0), p(.46, 1.05), p(1.2, 1.05)),
  p(reach, 1.05)
], 8, 10);
export const bridgeDrawing = boardGeometry({
  main: bridgeMain,
  left: circularTrack(11, 0, 5),
  bridge: circularTrack(11, 5, 1),
  right: circularTrack(11, 6, 5)
}, p(240, 300), [0, 28, 865, 388], { junctionAngles: { J: 0 } });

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

const fixedDrawings = {
  'low-bridge': bridgeDrawing, 'school-y': schoolYDrawing, 'school-triangle': schoolTriangleDrawing,
  ...campaignDrawings, ...generalPreviewDrawings
};

function landscapeQuarterTurn(drawing, labelOffsets, labels) {
  // SVG coordinates point down. Turning clockwise sends (x, y) to (-y, x).
  const tracks = Object.fromEntries(Object.entries(drawing.tracks).map(([id, points]) =>
    [id, points.map(({ x, y }) => p(-y, x))]));
  const junctionAngles = drawing.junctionAngles && Object.fromEntries(Object.entries(drawing.junctionAngles).map(([id, angle]) =>
    [id, angle + 90]));
  return fitDrawing({ ...drawing, junctionAngles, labels }, tracks, [85, 46, 72, 48], labelOffsets);
}

const landscapeDrawings = {
  'echange-sur-un-y': landscapeQuarterTurn(fixedDrawings['echange-sur-un-y'], {
    v1: [119, 4], v2: [0, 40], v3: [0, 40]
  }),
  'triangle-deux-wagons': landscapeQuarterTurn(fixedDrawings['triangle-deux-wagons'], {
    jk: [90, -6], km: [0, 29], mj: [0, -25], a: [0, -51], b: [12, 47], c: [-42, 29]
  }, {
    jk: 'Arc est', km: 'Arc sud', mj: 'Arc nord'
  }),
  'losange-rebroussements': landscapeQuarterTurn(fixedDrawings['losange-rebroussements'], {
    v1: [81, 20], v2: [90, -30], v3: [-71, 41], v4: [-68, -43],
    v5: [27, 28], v6: [90, 19], v7: [111, -9], v8: [0, -22]
  }, {
    v2: 'Arc nord-est', v3: 'Arc sud-ouest', v4: 'Arc nord-ouest', v7: 'Garage nord'
  })
};

export function drawingFor(puzzle) {
  if (Object.hasOwn(consistPreviewDrawings, puzzle.id)) return consistPreviewDrawings[puzzle.id].desktop;
  if (puzzle.id === 'cour-des-six-wagons') return drawYard(puzzle);
  if (puzzle.family) return formationDrawing(puzzle);
  if (puzzle.id === 'tutorial') {
    const { tracks: { west, east, lead, siding }, unit } = drawCrossing(4, 4, 1, 1);
    return { unit, viewBox: [-10, 168, 540, 232], tracks: { west, east, siding: [...lead, ...siding.slice(1)] },
      labelOffsets: { west: [0, 30], east: [0, 30], siding: [71, 0] } };
  }
  if (puzzle.wagons) {
    const lengths = ['west', 'east', 'lead', 'siding'].map(id => puzzle.definition.segments.find(segment => segment.id === id).length);
    return drawCrossing(...lengths);
  }
  return landscapeDrawings[puzzle.id] ?? fixedDrawings[puzzle.id];
}

function portraitCrossing(drawing) {
  const junction = drawing.tracks.east[0];
  const tracks = Object.fromEntries(Object.entries(drawing.tracks).map(([id, points]) => [id,
    points.map(({ x, y }) => p(junction.y - y, x - junction.x))]));
  const points = Object.values(tracks).flat();
  const left = Math.min(...points.map(point => point.x)) - 58;
  const right = Math.max(...points.map(point => point.x)) + 46;
  const top = tracks.west[0].y - 28;
  const bottom = tracks.east.at(-1).y + 28;
  return { ...drawing, tracks, viewBox: [left, top, right - left, bottom - top],
    labels: { west: 'Tiroir du haut', east: 'Voie du bas' },
    labelOffsets: { west: [79, 0], east: [70, 0], siding: [0, -22], lead: [77, 26] } };
}

function quarterTurn(radius) {
  const handle = .55228475 * radius;
  return cubic(p(0, 0), p(handle, 0), p(radius, radius - handle), p(radius, radius));
}

function downwardSiding(length, maximumRadius = .72) {
  const radius = Math.min(maximumRadius, length / 2), turn = quarterTurn(radius);
  return [...turn, p(radius, radius + length - lengthsAlong(turn).at(-1))];
}

function bridgePortraitSiding(length) {
  const radius = .34, turn = quarterTurn(radius), knee = 4.2;
  const route = [...turn, ...turn.map(({ x, y }) => p(radius - y, knee + x))];
  return [...route, p(lengthsAlong(route).at(-1) - length, knee + radius)];
}

function fitDrawing(drawing, tracks, padding, labelOffsets = drawing.labelOffsets) {
  const points = Object.values(tracks).flat();
  const [left, top, right, bottom] = padding;
  const minX = Math.min(...points.map(point => point.x)) - left;
  const minY = Math.min(...points.map(point => point.y)) - top;
  const maxX = Math.max(...points.map(point => point.x)) + right;
  const maxY = Math.max(...points.map(point => point.y)) + bottom;
  return { ...drawing, tracks, labelOffsets, viewBox: [minX, minY, maxX - minX, maxY - minY] };
}

export function portraitDrawing(puzzle, drawing = drawingFor(puzzle)) {
  if (Object.hasOwn(consistPreviewDrawings, puzzle.id)) return consistPreviewDrawings[puzzle.id].portrait;
  if (Object.hasOwn(landscapeDrawings, puzzle.id)) return fixedDrawings[puzzle.id];
  if (puzzle.id === 'cour-des-six-wagons') return drawYard(puzzle, true);
  if (puzzle.family) return formationDrawing(puzzle, true);
  if (puzzle.wagons || puzzle.id === 'tutorial') return portraitCrossing(drawing);
  const { tracks, unit } = drawing;
  const length = id => puzzle.definition.segments.find(segment => segment.id === id).length;
  const place = (points, origin, direction) => points.map(({ x, y }) => p(origin.x + direction * x * unit, origin.y + y * unit));
  if (tracks.bridge) {
    const main = tracks.main ? 'main' : 'base';
    const siding = tracks.main ? bridgePortraitSiding(length(main)) : downwardSiding(length(main), .35);
    const branch = place(siding, tracks[main][0], 1);
    return fitDrawing(drawing, { ...tracks, [main]: branch }, [77, 71, 108, 25], {
      [main]: [70, 0], left: [-58, 0], right: [58, 0], bridge: [0, -53]
    });
  }
  if (puzzle.id.startsWith('school-')) {
    const west = place(downwardSiding(length('west')), tracks.west.at(-1), -1).toReversed();
    const east = place(downwardSiding(length('east')), tracks.east[0], 1);
    return fitDrawing(drawing, { ...tracks, west, east }, [54, 45, 54, 26], {
      west: [65, 20], east: [-65, 20], left: [-38, -20], right: [48, -18], base: [0, 24], north: [82, 0]
    });
  }
  return drawing;
}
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
  W1: { label: 'Wagon bleu', mark: 'A', color: blue },
  W2: { label: 'Wagon rouge', mark: 'B', color: red },
  W3: { label: 'Wagon jaune', mark: 'C', color: '#d3b278' },
  W4: { label: 'Wagon vert', mark: 'D', color: '#86bb9e' },
  W5: { label: 'Wagon orange', mark: 'E', color: '#ce986d' },
  W6: { label: 'Wagon magenta', mark: 'F', color: '#c684bd' },
  X: { label: 'Wagon bleu', mark: 'A', color: blue },
  Y: { label: 'Wagon rouge', mark: 'B', color: red }
};
function locateOnWalk(model, walk, distance) {
  let d = distance;
  for (let i = 0; i < walk.length; i++) {
    const step = walk[i], length = model.segmentById[step.segment].length;
    if (d <= length || i === walk.length - 1) {
      return { segment: step.segment, offset: step.direction === 1 ? d : length - d };
    }
    d -= length;
  }
}

export function onWalk(model, walk, distance, drawing = crossingDrawing) {
  const { segment, offset } = locateOnWalk(model, walk, distance);
  const rail = drawing.tracks[segment], measure = measureRail(rail);
  return atDistance(rail, offset / model.segmentById[segment].length * measure.length, measure);
}

export function formationPoints(logical, placement, id, drawing) {
  const { path, total } = logical.groups.get(id);
  const start = placement[id];
  return [start, start + total / 2, start + total].map(distance => onWalk(logical.model, path, distance, drawing));
}

function vehicleWalk(logical, placement, vehicle) {
  const { group, member } = logical.vehicles.get(vehicle);
  const { path, prefix, members } = logical.groups.get(group);
  const start = placement[group] + prefix[member], end = placement[group] + prefix[member + 1];
  return { path, start, end, forward: members[member].forward };
}

export function gripFraction(logical, placement, vehicle, pointer, drawing) {
  const { path, start, end, forward } = vehicleWalk(logical, placement, vehicle);
  const points = strokeOnWalk(logical.model, path, start, end, drawing);
  const fraction = projectRail(points, pointer).distance / measureRail(points).length;
  return forward ? fraction : 1 - fraction;
}

export function vehicleReference(logical, placement, vehicle, fraction) {
  const { path, start, end, forward } = vehicleWalk(logical, placement, vehicle);
  const distance = start + (forward ? fraction : 1 - fraction) * (end - start);
  return locateOnWalk(logical.model, path, distance);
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
      const progress = prefix + distance / length * metric;
      if (start < progress && progress < end) points.push(vertices[index]);
    }
    prefix += metric;
  }
  points.push(onWalk(model, walk, end, drawing)); return points;
}
export function stockOnPath(model, members, path, q, id, drawing) {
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
