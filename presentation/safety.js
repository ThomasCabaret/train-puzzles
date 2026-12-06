import { segmentEnds } from '../model/network.js';
import { stockDrawing } from './scene.js';
import { measureRail } from './rail-geometry.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function pointSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = dx * dx + dy * dy;
  const t = d ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d)) : 0;
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}
function segmentDistance(a, b, c, d) {
  const overlaps = axis => Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis])) <=
    Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis]));
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (abC * abD < 0 && cdA * cdB < 0 && overlaps('x') && overlaps('y')) return 0;
  return Math.min(pointSegment(a, c, d), pointSegment(b, c, d), pointSegment(c, a, b), pointSegment(d, a, b));
}
/** Capsule envelopes of the actual SVG body paths, including their round caps.
 * Hooks intentionally coincide at contacts; body intersections never should.
 */
export function bodyCollisions(vehicles, width = stockDrawing.bodyWidth) {
  const collisions = [];
  for (let i = 0; i < vehicles.length; i++) for (let j = i + 1; j < vehicles.length; j++) {
    const a = vehicles[i], b = vehicles[j]; let gap = Infinity;
    for (let k = 1; k < a.points.length; k++) for (let l = 1; l < b.points.length; l++) gap = Math.min(gap, segmentDistance(a.points[k - 1], a.points[k], b.points[l - 1], b.points[l]));
    if (gap < width - 1e-6) collisions.push({ a: a.id, b: b.id, overlap: width - gap });
  }
  return collisions;
}

/** Check the port tangents and the common arc-length scale of the board. */
export function validateDrawing(model, drawing) {
  const ports = new Map();
  for (const segment of model.definition.segments) {
    const points = drawing.tracks[segment.id];
    if (!points || points.length < 2) throw Error(`Tracé absent : ${segment.id}`);
    for (const direction of [1, -1]) {
      const end = segmentEnds(model, { segment: segment.id, direction })[0];
      const p = direction === 1 ? points[0] : points.at(-1), q = direction === 1 ? points[1] : points.at(-2);
      ports.set(`${end.junction}/${end.port}`, { p, dx: q.x - p.x, dy: q.y - p.y });
    }
  }
  for (const junction of model.definition.junctions) {
    const ends = junction.ports.map(port => ports.get(`${junction.id}/${port}`));
    if (ends.some(e => distance(e.p, ends[0].p) > 1e-6)) throw Error(`Jonction graphique discontinue : ${junction.id}`);
    for (const mode of junction.modes) for (const route of mode.routes) {
      const [a, b] = route.ports.map(port => ports.get(`${junction.id}/${port}`));
      if (a.dx * b.dx + a.dy * b.dy > 1e-6) throw Error(`Virage aigu autorisé au dessin : ${junction.id}`);
      const sine = Math.abs(a.dx * b.dy - a.dy * b.dx) / (Math.hypot(a.dx, a.dy) * Math.hypot(b.dx, b.dy));
      if (!Number.isFinite(sine) || sine > .018) throw Error(`Tangentes non alignées : ${junction.id}`);
    }
  }
  for (const segment of model.definition.segments) {
    const length = measureRail(drawing.tracks[segment.id]).length;
    if (!(Math.abs(length - drawing.unit * segment.length) < .02)) throw Error(`Échelle de longueur incohérente : ${segment.id}`);
  }
  return true;
}
