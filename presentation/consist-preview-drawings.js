import { campaignDrawings } from './campaign-drawings.js';
import { fittedSpan } from './general-preview-drawings.js';
import { boardGeometry, point as p, railUnit } from './rail-geometry.js';
import { consistPreviewGeometry } from './consist-preview-geometry.js';

function bendSiding([origin, heading, bend, length, lead, arc, samples]) {
  const project = (point, angle, distance) => p(point.x + Math.cos(angle) * distance, point.y + Math.sin(angle) * distance);
  const start = p(...origin), curve = [start, project(start, heading, lead)];
  for (let i = 0; i < samples; i++) curve.push(project(curve.at(-1), heading + (i + .5) * bend / samples, arc / samples));
  return [...curve, project(curve.at(-1), heading + bend, length - lead - arc)];
}

function compactTriangle() {
  const { jk, km, mj, a, b, c } = campaignDrawings['triangle-compact'].tracks;
  const rails = { v1: jk.toReversed(), v2: km, v3: mj.toReversed(), v4: b, v5: a, v6: c };
  return Object.fromEntries(Object.entries(rails).map(([id, points]) => [id, points.map(({ x, y }) => p(x / railUnit, y / railUnit))]));
}

function makeDrawing(tracks, { angle, labels }, bridgeTrack) {
  const radians = angle * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
  const rotated = Object.fromEntries(Object.entries(tracks).map(([id, points]) =>
    [id, points.map(({ x, y }) => p(c * x - s * y, s * x + c * y))]));
  const all = Object.values(rotated).flat();
  const x = all.map(point => point.x * railUnit), y = all.map(point => point.y * railUnit);
  const left = Math.min(...x) - 125, top = Math.min(...y) - 95;
  const viewBox = [left, top, Math.max(...x) - left + 125, Math.max(...y) - top + 95];
  return boardGeometry(rotated, p(0, 0), viewBox, { labelOffsets: labels, bridgeTrack });
}

export const consistPreviewDrawings = Object.fromEntries(Object.entries(consistPreviewGeometry).map(([id, spec]) => {
  const tracks = spec.reuseCompactTriangle ? compactTriangle() : {
    ...Object.fromEntries(Object.entries(spec.lines).map(([id, ends]) => [id, ends.map(point => p(...point))])),
    ...Object.fromEntries(Object.entries(spec.spans).map(([id, [from, to, controls]]) =>
      [id, fittedSpan(p(...from), p(...to), controls)])),
    ...Object.fromEntries(Object.entries(spec.sidings).map(([id, points]) => [id, bendSiding(points)]))
  };
  return [id, {
    desktop: makeDrawing(tracks, spec.desktop, spec.bridgeTrack),
    portrait: makeDrawing(tracks, spec.portrait, spec.bridgeTrack)
  }];
}));
