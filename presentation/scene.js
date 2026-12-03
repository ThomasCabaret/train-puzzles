import { reverseGroup } from '../model/transitions.js';

/** Drawing objects only. Metric ports, capacities and routes live in model/. */
export const crossingDrawing = {
  width: 1100, height: 480,
  tracks: {
    west: [{ x: 60, y: 330 }, { x: 480, y: 330 }],
    east: [{ x: 480, y: 330 }, { x: 1040, y: 330 }],
    lead: [{ x: 480, y: 330 }, { x: 477, y: 300 }, { x: 455, y: 280 }, { x: 420, y: 270 }],
    siding: [{ x: 420, y: 270 }, { x: 420, y: 150 }]
  }
};
export const stockDrawing = { bodyWidth: 16, outlineWidth: 20, bodyInset: 17, hookRadius: 5, hookStemInset: 10 };
export const bridgeDrawing = {
  width: 1100, height: 480,
  tracks: {
    main: [{ x: 550, y: 400 }, { x: 1040, y: 400 }],
    left: [{ x: 550, y: 400 }, { x: 430, y: 400 }, { x: 345, y: 375 }, { x: 280, y: 320 }, { x: 250, y: 245 }, { x: 270, y: 175 }, { x: 330, y: 120 }, { x: 425, y: 100 }],
    bridge: [{ x: 425, y: 100 }, { x: 475, y: 100 }],
    right: [{ x: 475, y: 100 }, { x: 560, y: 120 }, { x: 620, y: 175 }, { x: 650, y: 245 }, { x: 620, y: 310 }, { x: 560, y: 345 }, { x: 550, y: 400 }]
  }
};
const schoolStyle = {
  L: { label: 'Locomotive', mark: 'L', color: '#b7c7a6' },
  X: { label: 'Wagon vert', mark: 'A', color: '#73bd78' },
  Y: { label: 'Wagon violet', mark: 'B', color: '#c794cf' }
};
export const schoolTriangleDrawing = {
  width: 1100, height: 480, stockStyle: schoolStyle, stockDrawing: { bodyInset: 22, hookStemInset: 16 },
  tracks: {
    west: [{ x: 250, y: 370 }, { x: 330, y: 370 }],
    base: [{ x: 330, y: 370 }, { x: 770, y: 370 }],
    east: [{ x: 770, y: 370 }, { x: 1010, y: 370 }],
    left: [{ x: 330, y: 370 }, { x: 335, y: 325 }, { x: 405, y: 260 }, { x: 510, y: 210 }, { x: 550, y: 170 }],
    right: [{ x: 550, y: 170 }, { x: 590, y: 210 }, { x: 695, y: 260 }, { x: 765, y: 325 }, { x: 770, y: 370 }],
    north: [{ x: 550, y: 170 }, { x: 550, y: 20 }]
  }
};
export const schoolYDrawing = structuredClone(schoolTriangleDrawing);
schoolYDrawing.tracks.west[0].x = 50;
schoolYDrawing.tracks.north[1].y = 85;
export const stockStyle = {
  LA: { label: 'Locomotive A', mark: 'A', color: '#67b9ae' },
  A1: { label: 'Wagon A1', mark: 'A1', color: '#67b9ae' },
  A2: { label: 'Wagon A2', mark: 'A2', color: '#67b9ae' },
  LB: { label: 'Locomotive B', mark: 'B', color: '#e9a365' },
  B1: { label: 'Wagon B1', mark: 'B1', color: '#e9a365' },
  B2: { label: 'Wagon B2', mark: 'B2', color: '#e9a365' },
  L: { label: 'Locomotive', mark: 'L', color: '#b7c7a6' },
  X: { label: 'Wagon bleu', mark: 'A', color: '#67b9ce' },
  Y: { label: 'Wagon rouge', mark: 'B', color: '#de8a77' }
};
export function onPolyline(points, fraction) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let d = Math.max(0, Math.min(1, fraction)) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (d <= lengths[i] || i === lengths.length - 1) {
      const ratio = lengths[i] ? d / lengths[i] : 0;
      return { x: points[i].x + ratio * (points[i + 1].x - points[i].x), y: points[i].y + ratio * (points[i + 1].y - points[i].y) };
    }
    d -= lengths[i];
  }
  return points[0];
}
export function onWalk(model, walk, distance, drawing = crossingDrawing) {
  let d = distance;
  for (let i = 0; i < walk.length; i++) {
    const step = walk[i], length = model.segmentById[step.segment].length;
    if (d <= length || i === walk.length - 1) return onPolyline(drawing.tracks[step.segment], step.direction === 1 ? d / length : 1 - d / length);
    d -= length;
  }
}
function strokeOnWalk(model, walk, start, end, drawing) {
  const points = [onWalk(model, walk, start, drawing)]; let prefix = 0;
  for (const step of walk) {
    const vertices = step.direction === 1 ? drawing.tracks[step.segment] : drawing.tracks[step.segment].toReversed();
    const lengths = vertices.slice(1).map((p, i) => Math.hypot(p.x - vertices[i].x, p.y - vertices[i].y));
    const total = lengths.reduce((a, b) => a + b, 0), metric = model.segmentById[step.segment].length;
    let distance = 0;
    for (let i = 0; i < vertices.length; i++) {
      const progress = prefix + distance / total * metric;
      if (start < progress && progress < end) points.push(vertices[i]);
      distance += lengths[i] || 0;
    }
    prefix += metric;
  }
  points.push(onWalk(model, walk, end, drawing)); return points;
}
function stockOnPath(model, members, path, q, id, drawing) {
  const paint = { ...stockDrawing, ...drawing.stockDrawing };
  const result = []; let prefix = 0;
  for (const member of members) {
    const v = model.stockById[member.vehicle], start = q + prefix;
    const full = strokeOnWalk(model, path, start, start + v.length, drawing);
    const length = full.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - full[i].x, p.y - full[i].y), 0);
    // Keep the shorter engine visibly elongated while leaving room for its hooks.
    const inset = Math.min(paint.bodyInset, length * .38);
    const points = slicePolyline(full, inset, length - inset);
    const center = onWalk(model, path, start + v.length / 2, drawing);
    const rear = onWalk(model, path, start, drawing), front = onWalk(model, path, start + v.length, drawing);
    const hooks = [];
    for (const [end, from, to] of [[member.forward ? 'rear' : 'front', 0, paint.hookStemInset], [member.forward ? 'front' : 'rear', length - paint.hookStemInset, length]]) {
      if (v[end].coupler) hooks.push({ end, points: slicePolyline(full, from, to), tip: end === (member.forward ? 'front' : 'rear') ? front : rear });
    }
    result.push({ id: member.vehicle, group: id, points, hooks, center, front: member.forward ? front : rear, rear: member.forward ? rear : front, engine: v.powered, color: (drawing.stockStyle || stockStyle)[member.vehicle]?.color || '#c5d3c5' });
    prefix += v.length;
  }
  return result;
}
function slicePolyline(points, from, to) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  const total = lengths.reduce((a, b) => a + b, 0), result = [onPolyline(points, from / total)];
  let d = 0;
  for (let i = 1; i < points.length; i++) {
    d += lengths[i - 1]; if (from < d && d < to) result.push(points[i]);
  }
  result.push(onPolyline(points, to / total)); return result;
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
