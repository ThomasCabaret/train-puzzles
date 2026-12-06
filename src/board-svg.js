import { t, msg } from './i18n.js';
import { escape } from './html.js';
import { stockDrawing } from '../presentation/scene.js';
import { atDistance, railEdges, railMark } from '../presentation/rail-geometry.js';

const path = points => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');

function markTransform({ x, y, angle }) {
  return `translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${angle.toFixed(3)})`;
}

export function trackMarkup(model, drawing, namesOnBoard, offsets) {
  const bridgeTrack = drawing.bridgeTrack ?? 'bridge';
  const bridge = drawing.tracks[bridgeTrack] && railMark(drawing.tracks[bridgeTrack],
    model.segmentById[bridgeTrack].length * drawing.unit / 2);
  const rails = [], marks = [], labels = [], markedJunctions = new Set();
  for (const segment of model.definition.segments) {
    const points = drawing.tracks[segment.id];
    rails.push(...railEdges(points).map(edge => `<path class="rail-line" data-rail="${segment.id}" d="${path(edge)}"/>`));
    for (let unit = 0; unit <= segment.length; unit++) {
      const junction = unit === 0 ? segment.from.junction : unit === segment.length ? segment.to.junction : null;
      if (junction && markedJunctions.has(junction)) continue;
      if (junction) markedJunctions.add(junction);
      const mark = railMark(points, unit * drawing.unit);
      if (junction && drawing.junctionAngles?.[junction] != null) mark.angle = drawing.junctionAngles[junction];
      const reach = junction && model.junctionById[junction].kind === 'buffer' ? 13 : 11;
      marks.push(`<path class="rail-tick${junction ? ' rail-tick-end' : ''}" d="M0 ${-reach}V${reach}" transform="${markTransform(mark)}"/>`);
    }
    const p = atDistance(points, segment.length * drawing.unit / 2);
    const [dx, dy] = offsets[segment.id];
    labels.push(`<text class="rail-label" data-rail-label="${segment.id}" x="${p.x + dx}" y="${p.y + dy}">${escape(t(namesOnBoard[segment.id]))} <tspan class="rail-capacity">· ${segment.length} u</tspan></text>`);
  }
  if (bridge) {
    const [dx, dy] = offsets[bridgeTrack];
    labels.push(`<text class="board-note" x="${bridge.x + dx}" y="${bridge.y + dy + 17}">${t('Locomotive seule')}</text>`);
  }
  const shadowGradient = bridge ? `<radialGradient id="bridge-shade">
    <stop stop-color="#000" stop-opacity=".62"/><stop offset=".62" stop-color="#000" stop-opacity=".44"/>
    <stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>` : '';
  const shadow = bridge ? `<circle class="bridge-shadow" cx="${bridge.x}" cy="${bridge.y}" r="11" fill="url(#bridge-shade)" aria-hidden="true"/>` : '';
  const deck = bridge ? `<g class="bridge-deck" transform="${markTransform(bridge)}" aria-hidden="true">
    <path d="M-9 -13 Q-4 0 -9 13 H9 Q4 0 9 -13 Z"/>
    <path class="bridge-edges" d="M-9 -13 Q-4 0 -9 13 M9 -13 Q4 0 9 13"/>
  </g>` : '';

  return `
    <defs>
      <pattern id="survey-dots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".65" fill="#272727" opacity=".14"/></pattern>
      ${shadowGradient}
    </defs>
    <rect id="board-background" fill="url(#survey-dots)"/>
    <g data-board-extent aria-hidden="true">${marks.join('')}</g>
    <g data-board-extent fill="none" stroke-linejoin="round" stroke-linecap="butt">${rails.join('')}</g>
    <g id="route-layer"></g><g id="reservation-layer" aria-hidden="true"></g>
    ${bridge ? `<g data-board-extent>${shadow}</g>` : ''}
    <g data-board-extent>${labels.join('')}</g><g id="stock-layer"></g>
    <g id="preview-layer" class="ghost-preview" aria-hidden="true"></g><g id="coupler-layer"></g>
    <g id="objective-layer" role="img" aria-label="${escape(t('Disposition de l’objectif'))}"></g>
    ${bridge ? `<g data-board-extent>${deck}</g>` : ''}`;
}

export function vehicleMarkup(v, style, { display = 'play', group, selected, busy, draggable } = {}) {
  const ghost = display === 'ghost';
  let angle = v.center.angle;
  if (angle > 90 || angle < -90) angle += 180;
  const hooks = `<g class="vehicle-hooks ${ghost ? 'ghost-hooks' : ''}" aria-hidden="true">${v.hooks.map(h => `<path d="${path(h.points)}"/><circle cx="${h.tip.x}" cy="${h.tip.y}" r="${stockDrawing.hookRadius}"/>`).join('')}</g>`;
  const arrow = `<path class="engine-chevron" aria-hidden="true" transform="translate(${v.center.x},${v.center.y}) rotate(${v.heading})" d="M-5 -3 -1.5 0 -5 3 M1 -3 4.5 0 1 3" stroke="${ghost ? '#fff' : '#222'}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  if (ghost) return `${hooks}<path class="ghost-outline" stroke-width="${stockDrawing.outlineWidth}" d="${path(v.points)}"/><path class="ghost-fill" stroke-width="${stockDrawing.bodyWidth}" d="${path(v.points)}" stroke="${v.color}"/>${v.engine ? arrow : `<text class="ghost-stock-label" transform="translate(${v.center.x},${v.center.y}) rotate(${angle})">${style.mark}</text>`}`;
  const art = `${hooks}<path class="stock-body-outline" stroke-width="${stockDrawing.outlineWidth}" d="${path(v.points)}"/><path class="stock-body" stroke-width="${stockDrawing.bodyWidth}" d="${path(v.points)}" stroke="${v.color}"/>${v.engine ? arrow : `<text class="stock-label" transform="translate(${v.center.x},${v.center.y}) rotate(${angle})">${style.mark}</text>`}`;
  if (display === 'goal') return `<g class="rail-stock">${art}</g>`;
  const label = t(style.label);
  const name = msg`Sélectionner ${label} et son convoi`;
  const hint = msg`${label} · ${v.units.length} u · sélectionner le convoi`;
  return `<g class="rail-stock ${v.group === group ? 'selected' : ''} ${v.id === selected ? 'focused' : ''} ${busy ? 'animating' : ''}" data-vehicle="${v.id}"${draggable ? ' data-draggable' : ''} tabindex="${busy ? -1 : 0}" role="button" aria-pressed="${v.group === group}" aria-label="${escape(name)}"><title>${escape(hint)}</title><path class="stock-hit" d="${path(v.points)}" stroke="transparent" stroke-width="44" stroke-linecap="round" fill="none" pointer-events="stroke"/>${art}</g>`;
}

export function couplerMarkup(vehicles, logical, actions, stockStyle, objective = false) {
  const byId = Object.fromEntries(vehicles.map(v => [v.id, v]));
  const dots = [], buttons = [];
  const add = (a, b, action, attached) => {
    const pa = byId[a.vehicle][a.end], pb = byId[b.vehicle][b.end], x = (pa.x + pb.x) / 2, y = (pa.y + pb.y) / 2;
    const art = `<circle class="ring" cx="${x}" cy="${y}" r="6"/><path class="coupler-symbol" d="M${x - 3} ${y}h6${attached ? '' : `M${x} ${y - 3}v6`}"/>`;
    if (objective) {
      dots.push(`<g class="coupler-toggle attached">${art}</g>`);
      return;
    }
    const i = buttons.push(action) - 1;
    const title = msg`${attached ? t('Dételer') : t('Atteler')} ${stockStyle[a.vehicle].mark} et ${stockStyle[b.vehicle].mark}`;
    dots.push(`<g class="coupler-toggle ${attached ? 'attached' : 'detached'}" data-coupling="${i}" tabindex="0" role="button" aria-label="${title}" aria-pressed="${attached}"><title>${title}</title><circle class="hit" cx="${x}" cy="${y}" r="15"/>${art}</g>`);
  };
  for (const g of logical.groups.values()) for (let at = 1; at < g.members.length; at++) {
    const a = g.members[at - 1], b = g.members[at];
    add({ vehicle: a.vehicle, end: a.forward ? 'front' : 'rear' }, { vehicle: b.vehicle, end: b.forward ? 'rear' : 'front' }, { type: 'split', group: g.id, at }, true);
  }
  for (const action of actions) {
    const { a, b } = action;
    const descriptor = e => {
      const g = logical.groups.get(e.group), m = e.side === 'start' ? g.members[0] : g.members.at(-1);
      return { vehicle: m.vehicle, end: e.side === 'start' ? (m.forward ? 'rear' : 'front') : (m.forward ? 'front' : 'rear') };
    };
    add(descriptor(a), descriptor(b), action, false);
  }
  return { html: dots.join(''), buttons };
}

export function routeMarkup(drawing, segments) {
  return [...segments].flatMap(id =>
    railEdges(drawing.tracks[id]).map(edge => `<path class="route-highlight" d="${path(edge)}"/>`)).join('');
}

export function reservationMarkup(model, drawing, occupiedPoints, reserved) {
  return (reserved ? railEdges(drawing.tracks.lead).map(edge => `<path class="reserved-rail" d="${path(edge)}"/>`).join('') : '') +
    occupiedPoints.map(junction => {
      const segment = model.definition.segments.find(s => s.from.junction === junction || s.to.junction === junction);
      const track = drawing.tracks[segment.id];
      const point = segment.from.junction === junction ? track[0] : track.at(-1);
      return `<circle class="reserved-point" cx="${point.x}" cy="${point.y}" r="11"/>`;
    }).join('');
}
