// Curve definitions use puzzle units. Each board converts them to SVG
// coordinates with the same scale before projecting rolling stock.
export const railUnit = 56;
export const point = (x, y) => ({ x, y });

export function lengthsAlong(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths.at(-1) + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  return lengths;
}

const measures = new WeakMap();
export function measureRail(points) {
  let measure = measures.get(points);
  if (!measure) {
    const distances = lengthsAlong(points);
    measure = { distances, length: distances.at(-1) };
    measures.set(points, measure);
  }
  return measure;
}

export function atDistance(points, distance, measure = measureRail(points)) {
  const { distances, length } = measure;
  const position = Math.max(0, Math.min(distance, length));
  let left = 0, right = points.length - 1;
  while (left + 1 < right) {
    const mid = (left + right) >> 1;
    if (distances[mid] <= position) left = mid;
    else right = mid;
  }
  const span = distances[right] - distances[left];
  const t = span > 0 ? (position - distances[left]) / span : 0;
  const a = points[left], b = points[right];
  return point(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y));
}

export function railMark(points, distance) {
  const a = atDistance(points, distance - .1), b = atDistance(points, distance + .1);
  return { ...atDistance(points, distance), angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI };
}

export function projectRail(points, point, from = 0, to = Infinity) {
  const measure = measureRail(points);
  const { distances, length } = measure;
  const start = Math.min(from, length), end = Math.min(to, length);
  const first = atDistance(points, start, measure);
  let distance = start, gap = (point.x - first.x) ** 2 + (point.y - first.y) ** 2;
  if (start === end) return { distance, gap };
  for (let i = 1; i < points.length && distances[i - 1] < end; i++) {
    const low = distances[i - 1], high = distances[i], span = high - low;
    if (high <= start || !span) continue;
    const a = points[i - 1], b = points[i];
    const dx = (b.x - a.x) / span, dy = (b.y - a.y) / span;
    const along = (point.x - a.x) * dx + (point.y - a.y) * dy;
    const at = Math.max(Math.max(start, low), Math.min(high, end, low + along));
    const squared = (point.x - a.x - (at - low) * dx) ** 2 + (point.y - a.y - (at - low) * dy) ** 2;
    if (squared < gap) { gap = squared; distance = at; }
  }
  return { distance, gap };
}

export function railEdges(points, halfGauge = 3.7) {
  const directions = points.slice(1).map((p, i) => {
    const dx = p.x - points[i].x, dy = p.y - points[i].y;
    const span = Math.hypot(dx, dy);
    return point(dx / span, dy / span);
  });
  const normals = points.map((_, i) => {
    // Bisect the two unit tangents. At a port use the end chord alone.
    const incoming = directions[Math.max(0, i - 1)];
    const outgoing = directions[Math.min(i, directions.length - 1)];
    const x = incoming.x + outgoing.x, y = incoming.y + outgoing.y;
    const length = Math.hypot(x, y);
    return point(-y / length, x / length);
  });
  return [-halfGauge, halfGauge].map(offset => points.map((p, i) =>
    point(p.x + offset * normals[i].x, p.y + offset * normals[i].y)));
}

export function cubic(a, b, c, d, samples = 64) {
  const parameters = [0, .0001, .001, ...Array.from({ length: samples - 1 }, (_, i) => (i + 1) / samples), .999, .9999, 1];
  return parameters.map(t => {
    const u = 1 - t;
    return point(u ** 3 * a.x + 3 * u ** 2 * t * b.x + 3 * u * t ** 2 * c.x + t ** 3 * d.x,
      u ** 3 * a.y + 3 * u ** 2 * t * b.y + 3 * u * t ** 2 * c.y + t ** 3 * d.y);
  });
}

export function fitLength(target, makeCurve, lower, upper) {
  for (let i = 0; i < 36; i++) {
    const middle = (lower + upper) / 2;
    if (lengthsAlong(makeCurve(middle)).at(-1) < target) lower = middle;
    else upper = middle;
  }
  const curve = makeCurve((lower + upper) / 2);
  if (Math.abs(lengthsAlong(curve).at(-1) - target) > 1e-6) throw Error('Longueur de courbe hors de l’intervalle de construction.');
  return curve;
}

export function circularTrack(total, start, length) {
  const samplesPerUnit = 160;
  const period = total * samplesPerUnit;
  const angleStep = 2 * Math.PI / period;
  // The sampled chords add up to exactly one rail unit per graduation.
  const radius = .5 / (samplesPerUnit * Math.sin(angleStep / 2));
  return Array.from({ length: length * samplesPerUnit + 1 }, (_, i) => {
    const angle = ((start * samplesPerUnit + i) % period) * angleStep;
    return point(-radius * Math.sin(angle), radius * (Math.cos(angle) - 1));
  });
}

export function boardGeometry(tracks, origin, viewBox, extra = {}) {
  return {
    unit: railUnit, viewBox, ...extra,
    tracks: Object.fromEntries(Object.entries(tracks).map(([id, points]) => [id, points.map(p => point(origin.x + railUnit * p.x, origin.y + railUnit * p.y))]))
  };
}
