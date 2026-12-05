import { t, markup, msg, languageButton, movesLabel } from './i18n.js';
import { gridCatalog } from '../model/grid-catalog.js';
import { levelDifficulty } from '../model/level-difficulty.js';
import { GridSession } from '../presentation/grid-session.js';
import { prepareGridSolution } from '../presentation/grid-solution.js';
import { scene as makeScene, animationScene as makeAnimationScene, drawingFor, portraitDrawing, formationPoints, gripFraction, stockDrawing, stockStyle as defaultStockStyle, vehicleReference } from '../presentation/scene.js';
import { dropSelector } from '../presentation/drag-destinations.js';
import { atDistance, railEdges, railMark } from '../presentation/rail-geometry.js';
import { evaluateGoal } from '../model/state.js';
import { validateDrawing } from '../presentation/safety.js';
import { boardGestures } from './board-gestures.js';
import { objectivePreview } from './objective-preview.js';
import { startTutorial, tutorialPage } from './tutorial.js';
import { portraitQuery, setupPortrait } from './portrait-layout.js';
import { setupBoardFrame } from './board-frame.js';

const $ = id => document.getElementById(id);
const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const path = points => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
const mode = document.body.dataset.puzzle, isBridge = mode === 'bridge', isSchool = mode?.startsWith('school'), secondSchool = mode === 'school-triangle';
const puzzle = gridCatalog[mode];
const isTutorial = mode === 'tutorial';
const isCampaign = Boolean(puzzle.labels);
const lengthOf = id => puzzle.definition.segments.find(s => s.id === id).length;
const desktopDrawing = drawingFor(puzzle);
const portraitMedia = matchMedia(portraitQuery);
const inPortrait = () => portraitMedia.matches;
const mobileDrawing = portraitDrawing(puzzle, desktopDrawing);
let drawing = inPortrait() ? mobileDrawing : desktopDrawing;
const stockStyle = drawing.stockStyle || defaultStockStyle;
const scene = (logical, placement) => makeScene(logical, placement, drawing);
const animationScene = (leg, fraction) => makeAnimationScene(leg, fraction, drawing);
const saveVersion = puzzle.saveVersion ?? (mode === 'crossing-three' ? 2 : 1);
const storageKey = `les-aiguilleurs:${puzzle.id}:grid:v${saveVersion}`;
const oldKey = isSchool ? `les-aiguilleurs:${puzzle.id}:mouse:v1` : isBridge ? 'les-aiguilleurs:bridge-mouse:v1' : null;
const names = puzzle.labels || { west: t('Voie de gauche'), east: t('Voie de droite'), siding: t('Petit garage'), lead: t('Zone de dégagement'), main: t('Voie principale'), left: t('Arc gauche'), right: t('Arc droit'), bridge: t('Sous le pont') };
const portraitNames = { west: t('Tiroir du haut'), east: t('Voie du bas'), siding: t('Garage'), lead: t('Dégagement') };
const trackNames = () => inPortrait() && (puzzle.wagons || isTutorial) ? portraitNames : names;
if (isSchool) Object.assign(names, { west: t('Tiroir gauche'), east: t('Tiroir droit'), base: t('Voie principale'), left: 'Bras gauche', right: 'Bras droit', north: t('Garage supérieur') });
const touchScreen = matchMedia('(hover: none)');
const dismissedVictories = new WeakSet();
let session, selected = null, choices = [], preview = null, previewInput = null, touchInput = touchScreen.matches;
let busy = false, animationId = 0, coupledButtons = [], planningId = 0, demonstration = null;
let tutorialShowsDestinations = false;
let movingRails = [], hoveredRail = null, resumed;
const atStart = () => session.current.key === session.initial.key && session.count === 0;
try {
  const saved = !isTutorial && (localStorage.getItem(storageKey) || (oldKey && localStorage.getItem(oldKey)));
  session = new GridSession(puzzle, JSON.parse(saved || 'null'));
  if (saved && !atStart()) resumed = { key: session.current.key, count: session.count };
} catch { session = new GridSession(puzzle); }

function save() {
  if (isTutorial) return;
  try { localStorage.setItem(storageKey, JSON.stringify((demonstration?.originalSession || session).serialize())); $('save-status').textContent = demonstration ? t('Votre partie est conservée') : t('Partie enregistrée'); }
  catch { $('save-status').textContent = t('Sauvegarde indisponible'); }
}
function status(message, warning = false) {
  $('status').textContent = message;
  $('status-mark').textContent = warning ? '!' : 'i';
  $('board-status').hidden = !message;
  $('board-status').classList.toggle('warning', warning);
}
function buildBoard() {
  validateDrawing(session.model, drawing);
  const board = $('board');
  const bridge = drawing.tracks.bridge && railMark(drawing.tracks.bridge, drawing.unit / 2);
  const rails = [], marks = [], labels = [], markedJunctions = new Set();
  const offsets = drawing.labelOffsets || (isSchool
    ? { base: [0, -32], west: [0, 29], east: [0, 29], left: [-88, -8], right: [92, -8], north: [90, 0] }
    : isBridge
      ? { main: [0, 34], left: [-78, 0], right: [78, 0], bridge: [0, -54] }
      : { west: [0, 38], east: [0, 38], lead: [-110, 0], siding: lengthOf('siding') > 3 ? [0, -23] : [128, -15] });
  const namesOnBoard = { ...trackNames() };
  if (isSchool) namesOnBoard.base = t('Voie de départ');
  if (puzzle.wagons) {
    namesOnBoard.west = inPortrait() ? t('Départ A') : t('Départ A · Arrivée B');
    namesOnBoard.east = inPortrait() ? t('Départ B') : t('Départ B · Arrivée A');
  }
  for (const segment of session.model.definition.segments) {
    const points = drawing.tracks[segment.id];
    rails.push(...railEdges(points).map(edge => `<path class="rail-line" data-rail="${segment.id}" d="${path(edge)}"/>`));
    for (let unit = 0; unit <= segment.length; unit++) {
      const junction = unit === 0 ? segment.from.junction : unit === segment.length ? segment.to.junction : null;
      if (junction && markedJunctions.has(junction)) continue;
      if (junction) markedJunctions.add(junction);
      const mark = railMark(points, unit * drawing.unit);
      if (junction && drawing.junctionAngles?.[junction] != null) mark.angle = drawing.junctionAngles[junction];
      const reach = junction && session.model.junctionById[junction].kind === 'buffer' ? 13 : 11;
      marks.push(`<path class="rail-tick${junction ? ' rail-tick-end' : ''}" d="M0 ${-reach}V${reach}" transform="${markTransform(mark)}"/>`);
    }
    const p = atDistance(points, segment.length * drawing.unit / 2);
    const [dx, dy] = offsets[segment.id];
    labels.push(`<text class="rail-label" data-rail-label="${segment.id}" x="${p.x + dx}" y="${p.y + dy}">${escape(t(namesOnBoard[segment.id]))} <tspan class="rail-capacity">· ${segment.length} u</tspan></text>`);
  }
  if (bridge) {
    const [dx, dy] = offsets.bridge;
    labels.push(`<text class="board-note" x="${bridge.x + dx}" y="${bridge.y + dy + 17}">${t('Locomotive seule')}</text>`);
  }
  const shadowGradient = bridge ? `<radialGradient id="bridge-shade">
    <stop stop-color="#000" stop-opacity=".62"/><stop offset=".62" stop-color="#000" stop-opacity=".44"/>
    <stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>` : '';
  const shadow = bridge ? `<circle class="bridge-shadow" cx="${bridge.x}" cy="${bridge.y}" r="20" fill="url(#bridge-shade)" aria-hidden="true"/>` : '';
  const deck = bridge ? `<g class="bridge-deck" transform="${markTransform(bridge)}" aria-hidden="true">
    <path d="M-17 -32 Q-9 0 -17 32 H17 Q9 0 17 -32 Z"/>
    <path class="bridge-edges" d="M-17 -32 Q-9 0 -17 32 M17 -32 Q9 0 17 32"/>
  </g>` : '';

  board.innerHTML = `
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
  const engineLength = session.model.definition.stock.find(v => v.powered).length;
  const wagonLength = session.model.definition.stock.find(v => !v.powered).length;
  $('length-legend').textContent = msg`1 unité entre deux traits de voie · Locomotive ${engineLength} u · Wagon ${wagonLength} u`;
  hoveredRail = null;
  paintRailHighlights();
  framing.refresh();
}

function markTransform({ x, y, angle }) {
  return `translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${angle.toFixed(3)})`;
}

function stockMarkup(v, display = 'play') {
  const ghost = display === 'ghost';
  const style = stockStyle[v.id];
  let angle = v.center.angle;
  if (angle > 90 || angle < -90) angle += 180;
  const hooks = `<g class="vehicle-hooks ${ghost ? 'ghost-hooks' : ''}" aria-hidden="true">${v.hooks.map(h => `<path d="${path(h.points)}"/><circle cx="${h.tip.x}" cy="${h.tip.y}" r="${stockDrawing.hookRadius}"/>`).join('')}</g>`;
  const arrow = `<path class="engine-chevron" aria-hidden="true" transform="translate(${v.center.x},${v.center.y}) rotate(${v.heading})" d="M-5 -3 -1.5 0 -5 3 M1 -3 4.5 0 1 3" stroke="${ghost ? '#fff' : '#222'}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  if (ghost) return `${hooks}<path class="ghost-outline" stroke-width="${stockDrawing.outlineWidth}" d="${path(v.points)}"/><path class="ghost-fill" stroke-width="${stockDrawing.bodyWidth}" d="${path(v.points)}" stroke="${v.color}"/>${v.engine ? arrow : `<text class="ghost-stock-label" transform="translate(${v.center.x},${v.center.y}) rotate(${angle})">${style.mark}</text>`}`;
  const art = `${hooks}<path class="stock-body-outline" stroke-width="${stockDrawing.outlineWidth}" d="${path(v.points)}"/><path class="stock-body" stroke-width="${stockDrawing.bodyWidth}" d="${path(v.points)}" stroke="${v.color}"/>${v.engine ? arrow : `<text class="stock-label" transform="translate(${v.center.x},${v.center.y}) rotate(${angle})">${style.mark}</text>`}`;
  if (display === 'goal') return `<g class="rail-stock">${art}</g>`;
  const group = selected ? session.groupOf(selected) : null;
  const label = t(style.label);
  const name = msg`Sélectionner ${label} et son convoi`;
  const hint = msg`${label} · ${v.units.length} u · sélectionner le convoi`;
  return `<g class="rail-stock ${v.group === group ? 'selected' : ''} ${v.id === selected ? 'focused' : ''} ${busy ? 'animating' : ''}" data-vehicle="${v.id}"${session.logical.poweredGroups.includes(v.group) && !demonstration && !busy ? ' data-draggable' : ''} tabindex="${busy ? -1 : 0}" role="button" aria-pressed="${v.group === group}" aria-label="${escape(name)}"><title>${escape(hint)}</title><path class="stock-hit" d="${path(v.points)}" stroke="transparent" stroke-width="44" stroke-linecap="round" fill="none" pointer-events="stroke"/>${art}</g>`;
}
function choiceLabel(choice, logical = session.logical) {
  if (choice.kind === 'contact' && choice.contact) {
    const other = choice.contact.a.group === choice.group ? choice.contact.b : choice.contact.a;
    const ids = choice.logical.groups.get(other.group).members.map(m => stockStyle[m.vehicle].mark).join(' · ');
    return msg`Au contact de ${ids}`;
  }
  if (choice.segment) return msg`${t(trackNames()[choice.segment])} · repère ${choice.repere}`;
  const g = choice.logical.groups.get(choice.group), cuts = g.cuts.filter(c => c.kind === 'coupling');
  const junctionName = index => {
    const step = g.path[index], segment = logical.model.segmentById[step.segment], node = step.direction === 1 ? segment.to.junction : segment.from.junction;
    return { A: t('Aiguillage gauche'), B: t('Aiguillage droit'), C: t('Sommet du Y') }[node] || t('Aiguillage');
  };
  if (choice.kind === 'partial') return msg`${junctionName(0)} · ${g.cuts.map(c => stockStyle[c.vehicle].mark).join(' / ')} à cheval · repère ${choice.repere}`;
  if (isSchool && cuts.length) return msg`${junctionName(g.cuts.indexOf(cuts[0]))} · séparer après ${stockStyle[cuts[0].after].mark}`;
  const boundary = cuts.length ? g.path.slice(g.cuts.indexOf(cuts[0]), g.cuts.indexOf(cuts[0]) + 2).map(s => s.segment) : [];
  if (boundary.includes('lead') && boundary.includes('siding')) return msg`Séparer après ${stockStyle[cuts[0].after].mark}, au repère du garage`;
  return cuts.length ? msg`Séparer après ${stockStyle[cuts[0].after].mark}, à l’aiguillage` : t('À cheval sur l’aiguillage');
}
function setPreview(index, input = null) {
  if (index === preview && input === previewInput) return;
  preview = index;
  previewInput = input;
  const choice = choices[index];
  const vehicles = choice && !busy ? scene(choice.logical, choice.placement).filter(v => v.group === choice.group) : [];
  $('preview-layer').innerHTML = vehicles.map(v => stockMarkup(v, 'ghost')).join('');
  $('destinations').querySelectorAll('[data-destination]').forEach(button => {
    button.classList.toggle('previewing', Number(button.dataset.destination) === index);
  });
  $('confirm-destination').hidden = !choice || input !== 'touch';
  if (choice && input === 'touch' && inPortrait()) {
    portrait.reveal(vehicles.find(v => v.id === selected)?.center);
  } else if (choice && input === 'touch') {
    const wrap = document.querySelector('.board-wrap'), bounds = wrap.getBoundingClientRect();
    const board = $('board'), matrix = board.getScreenCTM();
    const vehicle = vehicles.find(v => v.id === selected);
    if (vehicle && matrix && wrap.scrollWidth > wrap.clientWidth) {
      const x = matrix.a * vehicle.center.x + matrix.e;
      if (x < bounds.left + 35 || x > bounds.right - 35) wrap.scrollLeft += x - (bounds.left + bounds.right) / 2;
    }
    if (vehicle && matrix) {
      const y = matrix.d * vehicle.center.y + matrix.f;
      if (y < 28) window.scrollBy({ top: y - 28, behavior: 'instant' });
    }
  }
}
function couplingDots(vehicles, objective) {
  const byId = Object.fromEntries(vehicles.map(v => [v.id, v]));
  const { logical } = objective || session;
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
  if (objective) return dots.join('');
  for (const result of session.couplings) {
    const { a, b } = result.action;
    const descriptor = e => {
      const g = session.logical.groups.get(e.group), m = e.side === 'start' ? g.members[0] : g.members.at(-1);
      return { vehicle: m.vehicle, end: e.side === 'start' ? (m.forward ? 'rear' : 'front') : (m.forward ? 'front' : 'rear') };
    };
    add(descriptor(a), descriptor(b), result.action, false);
  }
  coupledButtons = buttons;
  return dots.join('');
}
function render(preserveStock = false) {
  objectiveButton.disabled = busy || Boolean(demonstration && !demonstration.done);
  if (objectiveButton.disabled) goalView.hide();
  if (preserveStock) {
    const activeGroup = session.groupOf(selected);
    for (const stock of $('stock-layer').querySelectorAll('[data-vehicle]')) {
      const id = stock.dataset.vehicle, member = session.groupOf(id) === activeGroup;
      stock.classList.toggle('selected', member);
      stock.classList.toggle('focused', id === selected);
      stock.setAttribute('aria-pressed', member);
    }
  } else {
    const vehicles = scene(session.logical, session.placement);
    $('stock-layer').innerHTML = vehicles.map(v => stockMarkup(v)).join('');
    $('coupler-layer').innerHTML = busy ? '' : couplingDots(vehicles);
  }
  $('move-count').textContent = session.count;
  const idleStart = atStart() && !busy && !demonstration;
  $('move-count').parentElement.classList.toggle('at-start', idleStart);
  $('reset').disabled = idleStart;
  $('resumed-game').hidden = !resumed || busy || Boolean(demonstration) ||
    session.current.key !== resumed.key || session.count !== resumed.count;
  $('undo').disabled = isTutorial || Boolean(demonstration) || (!busy && !session.history.length);
  $('redo').disabled = isTutorial || Boolean(demonstration || busy || !session.future.length);
  $('play-again').hidden = Boolean(demonstration && !demonstration.done);
  $('show-solution').disabled = Boolean(demonstration && !demonstration.done);
  $('show-solution').textContent = demonstration?.done ? t('Revoir la solution') : t('Voir la solution');
  $('solution-return').hidden = !demonstration;
  $('solution-progress').hidden = !demonstration;
  if (demonstration) $('solution-progress').textContent = demonstration.done ? t('Solution terminée. Vous pouvez revenir à votre partie.') : demonstration.total ? msg`Étape ${demonstration.index} / ${demonstration.total} · ${demonstration.label}` : t('Préparation de la solution…');
  const solved = session.solved, won = !isTutorial && solved && !busy && (!demonstration || demonstration.done);
  if (!solved) dismissedVictories.delete(session);
  $('victory').hidden = !won || dismissedVictories.has(session);
  document.querySelector('.board-stage').classList.toggle('is-solved', won);
  const goalLabels = isTutorial
    ? [[t('B–A à gauche'), t('Wagons B et A attelés dans le tiroir gauche')], [t('Locomotive à droite'), t('Locomotive revenue sur la voie de droite')]]
    : isCampaign
    ? puzzle.goal.goals.map(({ type, vehicle, segment, order }) => {
      if (type === 'formation') {
        const wagons = order.slice(1).map(id => stockStyle[id].mark).join('–');
        return [msg`Rame ${wagons}`, msg`Locomotive en tête, wagons ${wagons}, sur « ${t(names[segment])} »`];
      }
      const { label } = stockStyle[vehicle];
      const short = t({ W1: 'Bleu', W2: 'Rouge', W3: 'Ocre' }[vehicle] || label);
      return [short, msg`${t(label)} sur « ${t(names[segment])} »`];
    })
    : isSchool
    ? [[t('Locomotive'), t('Locomotive revenue à sa position initiale')], [t('Bleu'), t('Wagon bleu sur le bras droit')], [t('Rouge'), t('Wagon rouge sur le bras gauche')]]
    : isBridge
      ? [[t('Locomotive'), t('Locomotive sur la voie principale')], [t('Bleu'), t('Wagon bleu sur l’arc droit')], [t('Rouge'), t('Wagon rouge sur l’arc gauche')]]
      : [[t('Train A'), t('Train A à droite, locomotive en tête')], [t('Train B'), t('Train B à gauche, locomotive en tête')]];
  $('goals').innerHTML = puzzle.goal.goals.map((goal, i) => {
    const done = isSchool && i === 0 ? session.engineAtStart : evaluateGoal(session.logical, goal);
    const [label, detail] = goalLabels[i];
    const status = `${detail} · ${done ? t('atteint') : t('à faire')}`;
    return `<div class="goal${done ? ' done' : ''}" role="listitem" title="${escape(status)}"><span class="goal-icon" aria-hidden="true">✓</span><span aria-hidden="true">${escape(label)}</span><span class="sr-only">${escape(status)}</span></div>`;
  }).join('');
  const group = selected && session.logical.groups.get(session.groupOf(selected));
  const reserved = !busy && Boolean(puzzle.wagons) && session.logical.locks.J === 'siding';
  const ends = busy ? 0 : session.current.groups.reduce((mask, g) => mask | g.endpoints, 0);
  const occupiedPoints = session.model.definition.junctions.filter(j => ends & session.grid.junctionBits[j.id]).map(j => j.id);
  if (reserved && !occupiedPoints.includes('J')) occupiedPoints.push('J');
  $('reservation-layer').innerHTML = (reserved ? railEdges(drawing.tracks.lead).map(edge => `<path class="reserved-rail" d="${path(edge)}"/>`).join('') : '') +
    occupiedPoints.map(junction => {
      const segment = session.model.definition.segments.find(s => s.from.junction === junction || s.to.junction === junction);
      const track = drawing.tracks[segment.id];
      const point = segment.from.junction === junction ? track[0] : track.at(-1);
      return `<circle class="reserved-point" cx="${point.x}" cy="${point.y}" r="11"/>`;
    }).join('');
  $('switch-status').hidden = !occupiedPoints.length;
  $('switch-status').textContent = reserved ? t('Garage engagé · passage principal bloqué') :
    occupiedPoints.length > 1 ? t('Aiguillages occupés · traversées bloquées') : t('Aiguillage occupé · traversée bloquée');
  $('board-scale').textContent = busy ? t('Manœuvre en cours') : '';
  $('selection-panel').hidden = !group || (isTutorial && !tutorialShowsDestinations);
  portrait?.update(Boolean(group && !busy && !demonstration && (!isTutorial || tutorialShowsDestinations)), choices.length);
  $('selection-title').textContent = group ? `${t(stockStyle[selected].label)} · ${group.members.length > 1 ? msg`convoi de ${group.members.length} véhicules` : t('véhicule seul')}` : '';
  $('selected-stock').innerHTML = group ? group.members.map(m => `<button data-select="${m.vehicle}" style="--stock:${stockStyle[m.vehicle].color}" class="${m.vehicle === selected ? 'focused' : ''}" aria-pressed="${m.vehicle === selected}">${escape(t(stockStyle[m.vehicle].label))}</button>`).join('') : '';
  destinationHelp();
  $('destinations').innerHTML = busy ? '' : choices.map((c, i) => {
    const label = `${i + 1}. ${choiceLabel(c)} · ${movesLabel(c.legs.length)}`;
    return `<button class="destination-button" aria-label="${escape(label)}" title="${escape(label)}" data-destination="${i}">${i + 1}</button>`;
  }).join('');
  document.querySelector('.game').classList.toggle('is-moving', busy);
  setPreview(null);
}
function destinationHelp() {
  const powered = selected && session.logical.poweredGroups.includes(session.groupOf(selected));
  const count = choices.length === 1 ? t('1 position accessible') : msg`${choices.length} positions accessibles`;
  const instruction = touchInput ? t('Touchez un numéro pour voir la destination, puis Déplacer ici.') :
    t('Survolez un numéro pour voir la destination. Cliquez pour y aller.');
  $('selection-help').textContent = busy || demonstration || !selected ? '' :
    choices.length ? (inPortrait() ? t('Un toucher pour voir, un autre pour déplacer.') : `${count}. ${instruction}`) :
    powered ? t('Aucune destination disponible.') : t('Attelez une locomotive pour déplacer ce wagon.');
}
function select(id, preserveStock = false) {
  if (isTutorial || busy || demonstration) return;
  selected = id; choices = []; status('');
  const revision = ++planningId;
  const refresh = () => render(preserveStock);
  if (!session.logical.poweredGroups.includes(session.groupOf(id))) { refresh(); return; }
  const plan = () => {
    if (revision !== planningId || busy) return;
    try { choices = session.plan(id).choices; refresh(); }
    catch (error) { choices = []; refresh(); status(t(error.message), true); }
  };
  if (preserveStock) { plan(); return; }
  render();
  $('selection-help').textContent = t('Recherche des destinations du convoi…');
  // Give the selection a paint before the small synchronous local search.
  requestAnimationFrame(() => setTimeout(plan, 0));
}
function paintRailHighlights() {
  const segments = new Set(hoveredRail ? [...movingRails, hoveredRail] : movingRails);
  $('route-layer').innerHTML = [...segments].flatMap(id =>
    railEdges(drawing.tracks[id]).map(edge => `<path class="route-highlight" d="${path(edge)}"/>`)).join('');
}
function showRoute(leg) {
  movingRails = leg ? leg.action.walk.map(section => section.segment) : [];
  paintRailHighlights();
}
async function animate(choice, { demonstrating = false, guided = false, revealBoard = true } = {}) {
  if (busy || (demonstration && !demonstrating)) return false;
  gestures.cancel();
  const serial = ++animationId; planningId++; busy = true; render();
  status(guided ? '' : demonstrating ? playbackLabel(demonstration) : choice.legs.length > 1 ? t('Le convoi dégage l’aiguillage puis repart vers sa destination.') : t('Le convoi rejoint sa destination.'));
  const wrap = document.querySelector('.board-wrap'), bounds = wrap.getBoundingClientRect();
  if (revealBoard && !inPortrait() && (bounds.top < 0 || bounds.bottom > innerHeight)) {
    wrap.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  try {
    for (const leg of choice.legs) {
      if (serial !== animationId) return false;
      showRoute(leg);
      const distance = leg.to.placement[leg.action.group] + leg.relation.targetOffset - (leg.relation.sign * leg.from.placement[leg.action.group] + leg.relation.sourceOffset);
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : Math.max(250, Math.min(4000, distance * 190)) / (demonstrating ? solutionSpeed() : 1);
      await new Promise(resolve => {
        const start = performance.now();
        const tick = time => {
          if (serial !== animationId) { resolve(); return; }
          const t = Math.min(1, (time - start) / duration), ease = t * t * (3 - 2 * t);
          const frame = animationScene(leg, ease);
          $('stock-layer').innerHTML = frame.map(v => stockMarkup(v)).join('');
          // On narrow screens the board scrolls. Keep the chosen vehicle in
          // view throughout the rail path, including the reversing leg.
          const focus = frame.find(v => v.id === selected);
          if (focus && inPortrait()) {
            portrait.reveal(focus.center);
          } else if (focus && wrap.scrollWidth > wrap.clientWidth) {
            const board = $('board'), matrix = board.getScreenCTM();
            const x = matrix.a * focus.center.x + matrix.e - board.getBoundingClientRect().left;
            if (x < wrap.scrollLeft + 45) wrap.scrollLeft = x - 45;
            else if (x > wrap.scrollLeft + wrap.clientWidth - 45) wrap.scrollLeft = x - wrap.clientWidth + 45;
          }
          if (t < 1) requestAnimationFrame(tick); else resolve();
        };
        requestAnimationFrame(tick);
      });
    }
    if (serial !== animationId) return false;
    session.commit(choice); busy = false; choices = []; showRoute(null); save(); render();
    if (!demonstrating && !guided) {
      if (session.solved) { status(msg`Puzzle résolu en ${session.count} manœuvres.`); selected = null; render(); }
      else select(selected);
    }
    return true;
  } catch (error) {
    if (serial !== animationId) return false;
    busy = false; choices = []; showRoute(null); render(); status(msg`Manœuvre interrompue : ${t(error.message)}`, true);
    return false;
  }
}
function toggle(index) {
  if (busy || demonstration || !coupledButtons[index]) return;
  gestures.cancel();
  try {
    const action = coupledButtons[index]; session.toggle(action); save(); choices = []; render();
    if (session.solved) { selected = null; render(); status(msg`Puzzle résolu en ${session.count} manœuvres.`); }
    else if (selected) select(selected);
    else status(action.type === 'split' ? t('Liaison détachée. Cliquez sur un véhicule pour sélectionner son nouveau convoi.') : t('Véhicules attelés. Cliquez sur le convoi pour le déplacer.'));
  } catch (error) { status(t(error.message), true); }
}
function restoreAction(direction) {
  if (isTutorial) return;
  const undoing = direction === 'undo';
  if (demonstration) return;
  if (busy && !undoing) return;
  gestures.cancel();
  const cancelling = busy;
  if (busy) { animationId++; busy = false; }
  else if (!session[direction]()) return;
  planningId++;
  choices = []; showRoute(null); save(); render();
  if (selected && session.groupOf(selected)) select(selected);
  status(cancelling ? t('Manœuvre annulée.') : undoing ? t('Dernière action annulée.') : t('Dernière action rétablie.'));
}
function reset() { if (isTutorial) return; gestures.cancel(); if (demonstration) stopSolution(); animationId++; planningId++; busy = false; session.reset(); selected = null; choices = []; showRoute(null); save(); render(); status(t('Trains remis en place. Cliquez sur un véhicule pour jouer.')); }

const solutionSpeed = () => $('solution-fast').checked ? 4 : 1;
let solutionCache;
const preparedSolution = () => solutionCache ||= prepareGridSolution(mode);
function solutionSteps() {
  const { steps } = preparedSolution();
  $('solution-steps').innerHTML = steps.map((step, i) => `<li data-step="${i}">${escape(step.label)}</li>`).join('');
  return steps;
}
document.querySelector('.solution-transcript').addEventListener('toggle', event => {
  if (event.target.open && !demonstration) {
    try { solutionSteps(); } catch (error) { $('solution-steps').textContent = t(error.message); }
  }
});
function solutionDelay(milliseconds, run) {
  return new Promise(resolve => {
    const until = performance.now() + milliseconds / solutionSpeed();
    const tick = () => {
      if (demonstration !== run) resolve(false);
      else if (performance.now() >= until) resolve(true);
      else setTimeout(tick, 40);
    };
    tick();
  });
}
function stopSolution() {
  if (!demonstration) return;
  animationId++; planningId++; busy = false;
  session = demonstration.originalSession; selected = demonstration.originalSelected;
  demonstration = null; choices = []; showRoute(null); save(); render();
  if (selected) select(selected);
  status(t('Votre partie a été restaurée.'));
}
const playbackLabel = run => msg`Solution · ${run.index} / ${run.total} · ${run.label}`;
async function showSolution() {
  if (demonstration && !demonstration.done) return;
  gestures.cancel();
  if (demonstration) stopSolution();
  animationId++; planningId++; busy = false;
  const run = { originalSession: session, originalSelected: selected, done: false, index: 0, total: 0, label: '' };
  demonstration = run; session = new GridSession(puzzle); selected = null; choices = []; showRoute(null); render(); save();
  status(t('Préparation de la solution…'));
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  if (demonstration !== run) return;
  try {
    const steps = solutionSteps(); run.total = steps.length;
    const parkingMoves = steps.filter(step => step.parking && step.type === 'move').length;
    for (let i = 0; i < steps.length; i++) {
      if (demonstration !== run) return;
      const step = steps[i]; run.index = i + 1; run.label = step.label;
      $('solution-steps').querySelectorAll('li').forEach((li, index) => li.classList.toggle('current', index === i));
      selected = step.vehicle; render();
      status(playbackLabel(run));
      if (step.type === 'move') {
        if (!await animate(step.choice, { demonstrating: true })) {
          if (demonstration === run) throw Error(t('Déplacement de démonstration interrompu.'));
          return;
        }
      } else {
        const index = coupledButtons.findIndex(action => JSON.stringify(action) === JSON.stringify(step.action));
        const dot = $('coupler-layer').querySelector(`[data-coupling="${index}"]`);
        dot?.classList.add('solution-emphasis');
        if (!await solutionDelay(550, run)) return;
        session.toggle(step.action); render();
      }
      if (!await solutionDelay(350, run)) return;
    }
    if (!session.solved) throw Error(t('Objectif final non atteint.'));
    run.done = true; selected = null; render();
    status(parkingMoves ? msg`Solution en ${session.count - parkingMoves} manœuvres, suivie de ${parkingMoves} déplacements pour la mise en butée. Votre partie est conservée.` :
      msg`Solution terminée en ${session.count} manœuvres. Votre partie est conservée.`);
  } catch (error) {
    if (demonstration !== run) return;
    stopSolution(); status(msg`Lecture arrêtée : ${t(error.message)}`, true);
  }
}
function activate(event) {
  if (isTutorial || gestures.consumeClick(event)) return;
  const railControl = event.target.closest('[data-vehicle],[data-coupling]');
  if (event.target.closest('.board-wrap') && !railControl && dismissVictory()) return;
  if (busy || demonstration) return;
  if (event.target.closest('.board-wrap') && portrait?.close() && !railControl) return;
  const coupling = event.target.closest('[data-coupling]');
  if (coupling) { toggle(Number(coupling.dataset.coupling)); return; }
  const destination = event.target.closest('[data-destination]');
  if (destination) {
    const index = Number(destination.dataset.destination);
    if (!choices[index]) return;
    if (inPortrait()) {
      if (preview === index && previewInput === 'touch') animate(choices[index]);
      else setPreview(index, 'touch');
      return;
    }
    touchInput = event.pointerType ? ['touch', 'pen'].includes(event.pointerType) : event.detail > 0 && touchScreen.matches;
    if (touchInput) { destinationHelp(); setPreview(index, 'touch'); }
    else animate(choices[index]);
    return;
  }
  const vehicle = event.target.closest('[data-vehicle],[data-select]');
  if (vehicle) { select(vehicle.dataset.vehicle || vehicle.dataset.select); return; }
  if (event.target.closest('button,a,input,label,summary,[role="button"]')) return;
  if (preview !== null) setPreview(null);
  else clearSelection();
}
function dismissVictory() {
  const message = $('victory');
  if (message.hidden) return false;
  dismissedVictories.add(session);
  if (message.contains(document.activeElement)) {
    const control = inPortrait() ? document.querySelector('.portrait-level-button') : $('reset');
    control.focus({ preventScroll: true });
  }
  message.hidden = true;
  return true;
}
function clearSelection() {
  if (!selected) return;
  planningId++; selected = null; choices = []; render(); status('');
}
function previewDestination(event, input, leaving = false) {
  if (inPortrait() || busy || demonstration || previewInput === 'drag') return;
  const control = event.target.closest('[data-destination]');
  if (!control || (event.relatedTarget instanceof Node && control.contains(event.relatedTarget))) return;
  if (leaving) {
    if (previewInput === input) setPreview(null);
    return;
  }
  if (input === 'keyboard' && !control.matches(':focus-visible')) return;
  if (input === 'mouse') { touchInput = false; destinationHelp(); }
  setPreview(Number(control.dataset.destination), input);
}
function dialog(kind) {
  $('info-dialog').classList.toggle('report-dialog', kind === 'report');
  $('dialog-done').textContent = kind === 'report' ? t('Fermer') : t('C’est parti');
  if (kind === 'report') {
    const issue = new URL('https://github.com/ThomasCabaret/train-puzzles/issues/new');
    const level = document.querySelector('.desktop-level-title').textContent;
    issue.searchParams.set('body', msg`Niveau : ${level}\n\nÉtapes pour reproduire le bug :\n\nRésultat observé :\n\nRésultat attendu :\n`);
    $('dialog-content').innerHTML = markup`<h2>Signaler un bug</h2><p>Ouvrez un ticket sur GitHub et décrivez les étapes qui déclenchent le problème.</p><p><a href="${escape(issue.href)}" target="_blank" rel="noopener">Ouvrir un ticket sur GitHub</a></p>`;
    $('info-dialog').showModal();
    return;
  }
  const turnoutRule = markup`<p>Une extrémité pile sur une graduation d’aiguillage bloque la traversée. Un autre convoi peut venir au contact par une branche compatible pour s’y atteler.</p>`;
  const helpDestinations = inPortrait() ? t('Ouvrez « Destinations » et touchez un numéro pour afficher le fantôme. Touchez de nouveau le même numéro pour y aller.') :
    t('Survolez un numéro pour voir la destination. Sur écran tactile, touchez un numéro pour l’afficher, puis appuyez sur « Déplacer ici ».');
  if (isCampaign && kind === 'rules') {
    const bridgeRule = drawing.tracks.bridge ? markup`<p>Seule la locomotive est admise sous le pont.</p>` : '';
    const note = isTutorial ? t('Les cartes guident chaque manœuvre. Le premier puzzle jouable vous attend à la fin.') :
      t('Niveau issu de la recherche de circuits des Aiguilleurs. La démonstration rejoue une solution minimale sur la grille.');
    $('dialog-content').innerHTML = markup`<h2>${escape(t(puzzle.title))}</h2><p>Chaque véhicule doit tenir entièrement sur sa voie d’arrivée. Les lettres sur les wagons accompagnent leur couleur.</p><p>Un convoi attelé peut être poussé ou tiré. À chaque aiguillage, la voie commune donne accès aux deux branches.</p>${bridgeRule}${turnoutRule}<p class="source-note">${note}</p>`;
    $('info-dialog').showModal(); return;
  }
  if (isSchool && kind === 'rules') {
    $('dialog-content').innerHTML = markup`<h2>Le Y · ${secondSchool ? t('tiroir gauche court') : t('garage court')}</h2><p>Échangez les wagons bleu et rouge entre les deux bras, puis ramenez la locomotive seule à sa position initiale sur la voie principale.</p><p>${secondSchool ? t('Le tiroir gauche contient un wagon, mais pas la locomotive. Le garage supérieur accueille ici la locomotive et les deux wagons.') : t('Le garage du haut contient un seul wagon. La locomotive est trop longue pour y entrer entièrement. Les tiroirs latéraux sont suffisamment longs pour les manœuvres.')}</p><p>Au sommet, chaque bras rejoint le garage supérieur. Les deux bras ne communiquent pas directement : un convoi doit dégager les points avant de changer de branche. Un véhicule peut s’engager partiellement sur un aiguillage, sans pour autant le libérer.</p><p>Les attelages fonctionnent aux deux bouts. Un wagon ne bouge qu’avec une locomotive attelée ; les autres véhicules restent immobiles. Les destinations intermédiaires à cheval sur un aiguillage sont des étapes explicites.</p>${turnoutRule}<p class="source-note"><a href="${puzzle.source}" target="_blank" rel="noopener">Transum, Primary School Puzzle</a> · <a href="https://www.transum.org/software/shunting/Shunting3.png" target="_blank" rel="noopener">Les deux schémas originaux</a>. L’auteur rappelle les restrictions de mémoire, sans cotes complètes. Nous ne cumulons pas les restrictions des deux dessins.</p><p class="source-note">Cotes choisies : locomotive 2, wagons 1, base 6 et bras 3 ; ${secondSchool ? t('tiroirs gauche/droit 1/3 et garage supérieur 4') : t('tiroirs latéraux 6 et garage supérieur 1')}. La solution est trouvée par recherche logique, puis réalisée avec les destinations du joueur. Les arrêts du jeu sont alignés sur les graduations.</p>`;
    $('info-dialog').showModal(); return;
  }
  if (isBridge && kind === 'rules') {
    $('dialog-content').innerHTML = markup`<h2>Le pont bas · Low Bridge</h2><p>Échangez les wagons bleu et rouge entre les deux arcs, puis ramenez la locomotive sur la voie principale. Seule la locomotive peut passer sous le pont ; les wagons ne peuvent jamais y entrer, même pendant une manœuvre.</p><p>Au raccord du bas, la voie principale continue vers l’arc gauche. L’arc droit rejoint aussi l’arc gauche : il n’existe pas de virage direct entre la principale et l’arc droit.</p><p>Les attelages sont possibles aux deux bouts. Un wagon ne se déplace qu’avec la locomotive attelée. Chaque destination déplace uniquement le convoi sélectionné. Les positions près de l’aiguillage, au milieu et près du pont sont des étapes explicites ; aucun wagon détaché ne se recale automatiquement.</p>${turnoutRule}<p class="source-note"><a href="${puzzle.source}" target="_blank" rel="noopener">Énoncé Transum</a> · <a href="https://www.transum.org/software/shunting/Shunting2.png" target="_blank" rel="noopener">Schéma original</a>. La page publique donne l’énoncé et le dessin, sans solution détaillée pour ce puzzle. La démonstration a été trouvée et rejouée par notre moteur logique.</p><p class="source-note">Cotes d’adaptation : chaque véhicule mesure 1, chaque arc 5, le pont 1, la principale 10. Elles ne sont pas cotées dans l’original. Poussée et traction également décrites par <a href="https://statmath.wu.ac.at/~boehm/topics.pdf#page=20" target="_blank" rel="noopener">Walter Böhm, p.20–21</a>.</p>`;
    $('info-dialog').showModal(); return;
  }
  $('dialog-content').innerHTML = kind === 'rules' ? markup`<h2>Le croisement · Passing Trains</h2><p>Chaque locomotive retrouve ${puzzle.wagons === 1 ? t('son wagon') : t('ses wagons, dans le même ordre,')} puis repart de l’autre côté. On peut pousser ou tirer des véhicules attelés, par l’avant ou l’arrière.</p><p>Le garage accueille une locomotive et un wagon. Deux wagons immobilisés ensemble occupent aussi l’approche et bloquent le passage principal. Un aiguillage occupé doit être dégagé avant de prendre l’autre branche.</p>${turnoutRule}<p class="source-note">Énoncé du croisement à deux wagons : <a href="${puzzle.source}" target="_blank" rel="noopener">Transum, Classic Shunting Puzzles</a> · <a href="https://www.transum.org/software/shunting/Shunting1.png" target="_blank" rel="noopener">Dessin original</a>.<br><a href="${puzzle.clarification}" target="_blank" rel="noopener">Précision de l’auteur</a> : ne pas supposer que deux wagons tiennent dans le garage ; restituer les rames à l’identique.</p><p class="source-note">Longueurs choisies pour l’adaptation : locomotive 1, wagon 2, garage ${lengthOf('siding')} ; voies de gauche et de droite ${lengthOf('west')} et ${lengthOf('east')}. Le schéma d’origine ne cote pas ces longueurs. Les véhicules ne roulent qu’avec une locomotive attelée.</p>` : markup`<h2>Tout se joue sur les rails.</h2><ol><li><strong>Sélectionnez.</strong> Cliquez sur une locomotive ou un wagon : toute sa composante attelée est entourée.</li><li><strong>Composez.</strong> Les petits points pleins entre véhicules sont leurs liaisons. Cliquez pour dételer. Au contact, un point creux permet de ratteler.</li><li><strong>Choisissez une destination.</strong> ${helpDestinations} Vous pouvez aussi faire glisser le convoi sur le plateau et le lâcher quand son fantôme indique la destination voulue.</li><li><strong>Laissez manœuvrer.</strong> Le convoi suit les rails, règle les aiguillages et recule si nécessaire. Les autres véhicules restent en place.</li></ol><p>Un wagon détaché ne peut pas se déplacer seul. Sélectionnez une locomotive, amenez-la au contact puis cliquez sur le point d’attelage. Chaque marche continue dans un sens compte pour une manœuvre. Les attelages et les dételages ne sont pas comptés. Annuler revient sur le dernier clic.</p>`;
  if (kind === 'rules') $('dialog-content').insertAdjacentHTML('beforeend', markup`<h3>Conventions de cette partie</h3><p>Notre adaptation autorise aussi l’attelage entre locomotives et le déplacement d’une rame contenant une autre locomotive. Ce sont des choix de cette version ; le texte de Transum ne les précise pas explicitement.</p><h3>D’autres versions du classique</h3><p class="source-note"><a href="https://www.carendt.com/small-layout-scrapbook/page-45-january-2006/" target="_blank" rel="noopener">Carl Arendt</a> propose un garage pour un seul véhicule et interdit l’attelage à l’avant, tout en permettant de pousser. Un <a href="https://cs.nyu.edu/~shasha/papers/thought/222book.pdf#page=75" target="_blank" rel="noopener">exercice hébergé à NYU, p.65</a> étend une variante de Sam Loyd à n wagons et à n / n−1 wagons. Ces règles ne sont pas automatiquement celles de notre partie.</p>`);
  if (kind === 'help' && inPortrait() && !isTutorial) $('dialog-content').insertAdjacentHTML('beforeend', markup`<p>Touchez « Agrandir » pour jouer de plus près. Faites glisser le fond du plateau pour changer de zone, puis touchez « Vue d’ensemble » pour retrouver tout le circuit.</p>`);
  $('info-dialog').showModal();
  if (kind === 'rules') $('dialog-content').insertAdjacentHTML('beforeend', markup`<p>Le passage direct entre la gauche et la droite reste bloqué tant que l’approche du garage est occupée. La zone et l’aiguillage sont alors signalés en orange.</p>`);
}
const game = document.querySelector('.game');
if (!isTutorial) {
  const title = game.querySelector('.puzzle-heading h1');
  const titleRow = document.createElement('div'), rating = document.createElement('span');
  titleRow.className = 'puzzle-title-row';
  rating.className = 'difficulty-wheels';
  rating.setAttribute('role', 'img');
  rating.setAttribute('aria-label', msg`Difficulté : ${levelDifficulty[mode]} sur 6`);
  rating.title = rating.getAttribute('aria-label');
  rating.innerHTML = Array.from({ length: 6 }, (_, index) => `<i${index < levelDifficulty[mode] ? ' class="lit"' : ''} aria-hidden="true"></i>`).join('');
  title.before(titleRow);
  titleRow.append(title, rating);
}
const framing = setupBoardFrame($('board'), desktopDrawing.unit);
const reportButton = document.createElement('button');
reportButton.type = 'button';
reportButton.id = 'report-button';
reportButton.className = 'text-button';
reportButton.textContent = t('Signaler un bug');
reportButton.addEventListener('click', () => dialog('report'));
document.querySelector('.top-links').append(reportButton, languageButton('text-button language-choice'));
const toolbar = document.querySelector('.board-toolbar');
const toolbarState = toolbar.querySelector('.board-state');
const historyControls = document.querySelector('.board-history');
const resumedLabel = document.createElement('span');
resumedLabel.id = 'resumed-game';
resumedLabel.textContent = t('Partie reprise');
resumedLabel.title = t('Votre tentative sauvegardée a été reprise.');
resumedLabel.hidden = true;
toolbar.prepend(historyControls, toolbar.querySelector('.board-actions'), resumedLabel);
toolbar.append(toolbarState);
const objectiveButton = document.createElement('button');
objectiveButton.type = 'button';
objectiveButton.className = 'objective-preview-button';
objectiveButton.textContent = t('Voir l’objectif');
objectiveButton.setAttribute('aria-controls', 'objective-layer');
const objectiveTools = document.createElement('span');
objectiveTools.className = 'objective-tools';
objectiveTools.append(objectiveButton);
if (!isTutorial) {
  const tutorialLink = document.createElement('a');
  tutorialLink.href = `${document.documentElement.hasAttribute('data-preview') ? '../' : './'}${tutorialPage}`;
  tutorialLink.className = 'objective-preview-button';
  tutorialLink.textContent = t('Voir le tutoriel');
  objectiveTools.append(tutorialLink);
}
const objective = document.querySelector('.puzzle-objective p');
if (!objective.querySelector('.objective-copy')) {
  const copy = document.createElement('span');
  copy.className = 'objective-copy';
  copy.append(...objective.childNodes);
  objective.append(copy);
}
objective.append(' ', objectiveTools);
const goalView = objectivePreview(objectiveButton, document.querySelector('.board-stage'), () => {
  const layer = $('objective-layer');
  if (layer.hasChildNodes()) return true;
  try {
    const { target } = preparedSolution();
    const vehicles = scene(target.logical, target.placement);
    layer.innerHTML = vehicles.map(vehicle => stockMarkup(vehicle, 'goal')).join('') + couplingDots(vehicles, target);
    return true;
  } catch {
    status(t('Aperçu de l’objectif indisponible.'), true);
    return false;
  }
});
const gestures = boardGestures($('board'), {
  canDrag: () => !isTutorial && !busy && !demonstration,
  panInBoard: inPortrait,
  tap(vehicle) {
    portrait?.close();
    touchInput = true;
    select(vehicle);
  },
  prepare(vehicle, pointer) {
    portrait?.close();
    select(vehicle, true);
    if (!choices.length) return null;
    const grip = gripFraction(session.logical, session.placement, vehicle, pointer, drawing);
    const targets = choices.map(({ logical, placement, group }) => ({
      ...vehicleReference(logical, placement, vehicle, grip),
      anchors: formationPoints(logical, placement, group, drawing)
    }));
    return dropSelector(targets, drawing, session.model.definition.segments);
  },
  preview: index => setPreview(index, index === null ? null : 'drag'),
  drop(index) {
    if (choices[index]) animate(choices[index], { revealBoard: false });
  }
});
let tutorialView;
const portrait = setupPortrait(portraitMedia, {
  tutorial: isTutorial,
  unit: desktopDrawing.unit,
  framing,
  focusPoint() {
    const engine = session.model.definition.stock.find(vehicle => vehicle.powered);
    return formationPoints(session.logical, session.placement, session.groupOf(selected || engine.id), drawing)[1];
  },
  clearPreview: () => setPreview(null),
  onChange() {
    gestures.cancel();
    goalView.hide();
    drawing = inPortrait() ? mobileDrawing : desktopDrawing;
    buildBoard();
    render();
    tutorialView?.refresh();
  }
});
function highlightRail(event, entering) {
  if (event.pointerType !== 'mouse') return;
  const label = event.target.closest('[data-rail-label]');
  if (!label || (event.relatedTarget instanceof Node && label.contains(event.relatedTarget))) return;
  const id = label.dataset.railLabel;
  label.classList.toggle('highlighted', entering);
  hoveredRail = entering ? id : null;
  paintRailHighlights();
}
$('board').addEventListener('pointerover', event => highlightRail(event, true));
$('board').addEventListener('pointerout', event => highlightRail(event, false));

if (!isTutorial) {
  const title = document.querySelector('.puzzle-heading h1'), menu = $('solution-menu');
  let taps = 0, lastTap = 0;
  title.addEventListener('click', () => {
    const now = performance.now();
    if (now - lastTap > 800) taps = 0;
    lastTap = now;
    if (++taps < 5) return;
    taps = 0;
    menu.hidden = false;
    menu.open = true;
    menu.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
}

game.addEventListener('click', activate);
game.addEventListener('pointerdown', event => {
  if (!['touch', 'pen'].includes(event.pointerType)) return;
  touchInput = true; destinationHelp();
});
game.addEventListener('pointerover', event => { if (event.pointerType === 'mouse') previewDestination(event, 'mouse'); });
game.addEventListener('pointerout', event => { if (event.pointerType === 'mouse') previewDestination(event, 'mouse', true); });
game.addEventListener('focusin', event => previewDestination(event, 'keyboard'));
game.addEventListener('focusout', event => previewDestination(event, 'keyboard', true));
$('confirm-destination').addEventListener('click', () => {
  if (previewInput === 'touch' && choices[preview]) animate(choices[preview]);
});
$('board').addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key) && event.target.closest('[role="button"]')) { event.preventDefault(); activate(event); } });
$('close-victory').addEventListener('click', dismissVictory);
$('undo').addEventListener('click', () => restoreAction('undo'));
$('redo').addEventListener('click', () => restoreAction('redo'));
$('reset').addEventListener('click', reset); $('play-again').addEventListener('click', reset);
$('show-solution').addEventListener('click', showSolution); $('solution-return').addEventListener('click', stopSolution);
$('help-button').addEventListener('click', () => dialog('help')); $('rules-button').addEventListener('click', () => dialog('rules'));
$('close-dialog').addEventListener('click', () => $('info-dialog').close()); $('dialog-done').addEventListener('click', () => $('info-dialog').close());
document.addEventListener('keydown', event => {
  if ($('info-dialog').open) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
    event.preventDefault();
    restoreAction(key === 'y' || event.shiftKey ? 'redo' : 'undo');
  }
  if (event.key === 'Escape' && !goalView.hide() && !isTutorial && !gestures.cancel() && !dismissVictory() && !portrait?.close() && !busy && !demonstration) clearSelection();
});
window.addEventListener('pagehide', save);
buildBoard(); render(); save();
if (isTutorial) {
  $('selection-panel').inert = true;
  status('');
  tutorialView = startTutorial(preparedSolution().steps, {
    inPortrait,
    present(card) {
      goalView.hide();
      const { step, previewStep } = card;
      const move = previewStep || (step?.type === 'move' ? step : null);
      selected = move?.vehicle || card.vehicle || null;
      tutorialShowsDestinations = Boolean(previewStep);
      choices = previewStep ? session.plan(previewStep.vehicle).choices : move ? [move.choice] : [];
      render();
      if (move) {
        const index = choices.findIndex(choice => choice.endKey === move.choice.endKey);
        if (index >= 0) {
          setPreview(index, 'tutorial');
          if (previewStep) {
            const row = $('destinations'), button = row.children[index].getBoundingClientRect(), bounds = row.getBoundingClientRect();
            if (button.left < bounds.left || button.right > bounds.right) row.scrollLeft += button.left - bounds.left;
          }
        }
      }
      if (step?.type === 'coupling') {
        const index = coupledButtons.findIndex(action => JSON.stringify(action) === JSON.stringify(step.action));
        return `[data-coupling="${index}"]`;
      }
      return card.target || (selected ? `[data-vehicle="${selected}"]` : null);
    },
    async execute(step) {
      if (step.type === 'move') return animate(step.choice, { guided: true, revealBoard: false });
      session.toggle(step.action);
      return true;
    },
    undo() { session.undo(); },
    restart() {
      animationId++;
      busy = false;
      session = new GridSession(puzzle);
      showRoute(null);
      status('');
    }
  });
}
document.documentElement.removeAttribute('data-game-starting');
