import { projectRail, railMark } from './rail-geometry.js';

const tolerance = 1e-7;

function lateralOffset(point, mark) {
  const angle = mark.angle * Math.PI / 180;
  return (point.y - mark.y) * Math.cos(angle) - (point.x - mark.x) * Math.sin(angle);
}

function softMinimum(profile, offset, temperature) {
  const costs = profile.map(distance => (distance - offset) ** 2);
  const minimum = Math.min(...costs);
  return minimum - temperature * Math.log(costs.reduce((sum, cost) => sum + Math.exp((minimum - cost) / temperature), 0));
}

export function dropSelector(targets, drawing, segments) {
  if (!targets.length) return null;
  const temperature = (drawing.unit / 2) ** 2;
  const rails = new Map(segments.map(segment => [segment.id, {
    segment, points: drawing.tracks[segment.id], slots: new Map()
  }]));
  const addTarget = (rail, offset, anchors, index) => {
    const distance = Math.round(offset * drawing.unit / tolerance) * tolerance;
    if (!rail.slots.has(distance)) rail.slots.set(distance, []);
    rail.slots.get(distance).push({ index, anchors });
  };
  for (const [index, target] of targets.entries()) {
    const rail = rails.get(target.segment), { from, to, length } = rail.segment;
    const junction = target.offset < tolerance ? from.junction :
      length - target.offset < tolerance ? to.junction : null;
    if (junction === null) addTarget(rail, target.offset, target.anchors, index);
    // At a junction, a grip at the shared node belongs to each incident rail.
    else for (const other of rails.values()) {
      if (other.segment.from.junction === junction) addTarget(other, 0, target.anchors, index);
      if (other.segment.to.junction === junction) addTarget(other, other.segment.length, target.anchors, index);
    }
  }
  const active = [...rails.values()].filter(rail => rail.slots.size).map(({ points, slots }) => ({
    points,
    slots: [...slots].sort(([a], [b]) => a - b).map(([distance, options]) => {
      const mark = railMark(points, distance);
      const variants = options.map(({ index, anchors }) => {
        const profile = anchors.map(anchor => lateralOffset(anchor, mark));
        return { index, profile, neutral: softMinimum(profile, 0, temperature) };
      });
      return { distance, variants };
    })
  }));
  return point => {
    let rail, projected;
    for (const candidate of active) {
      const { points, slots } = candidate;
      const projection = projectRail(points, point, slots[0].distance, slots.at(-1).distance);
      if (!projected || projection.gap < projected.gap - tolerance) {
        rail = candidate;
        projected = projection;
      }
    }
    // Pick the graduation along the rail before letting the shape influence the result.
    const slot = rail.slots.reduce((best, candidate) =>
      Math.abs(candidate.distance - projected.distance) < Math.abs(best.distance - projected.distance) - tolerance ? candidate : best);
    if (slot.variants.length === 1) return slot.variants[0].index;
    const offset = lateralOffset(point, railMark(rail.points, projected.distance));
    let best = Infinity, index;
    for (const variant of slot.variants) {
      const score = softMinimum(variant.profile, offset, temperature) - variant.neutral;
      if (score < best - tolerance) { best = score; index = variant.index; }
    }
    return index;
  };
}
