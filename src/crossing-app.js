import { t, msg, languageButton, movesLabel } from './i18n.js';
import { gridCatalog } from '../model/grid-catalog.js';
import { levelDifficulty } from '../model/level-difficulty.js';
import { GridSession } from '../presentation/grid-session.js';
import { prepareGridSolution } from '../presentation/grid-solution.js';
import { scene as makeScene, animationScene as makeAnimationScene, drawingFor, portraitDrawing, formationPoints, gripFraction, stockStyle as defaultStockStyle, vehicleReference } from '../presentation/scene.js';
import { dropSelector } from '../presentation/drag-destinations.js';
import { escape } from './html.js';
import { openPuzzleDialog, showLevelUpdate } from './puzzle-dialog.js';
import { couplerMarkup, reservationMarkup, routeMarkup, trackMarkup, vehicleMarkup } from './board-svg.js';
import { validateDrawing } from '../presentation/safety.js';
import { boardGestures } from './board-gestures.js';
import { objectivePreview } from './objective-preview.js';
import { startTutorial } from './tutorial.js';
import { portraitQuery, setupPortrait } from './portrait-layout.js';
import { setupBoardFrame } from './board-frame.js';
import { animateFrames } from './board-animation.js';
import { playSolutionSteps } from './solution-replay.js';
import { usageCounters } from './usage.js';

const $ = id => document.getElementById(id);
const mode = document.body.dataset.puzzle, isBridge = mode === 'bridge', isSchool = mode?.startsWith('school');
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
const portraitNames = { siding: 'Garage', lead: 'Dégagement' };
const trackNames = () => ({
  ...(inPortrait() && (puzzle.wagons || isTutorial) ? portraitNames : names),
  ...drawing.labels
});
if (isSchool) Object.assign(names, { west: t('Tiroir gauche'), east: t('Tiroir droit'), base: t('Voie principale'), left: 'Bras gauche', right: 'Bras droit', north: t('Garage supérieur') });
const touchScreen = matchMedia('(hover: none)');
const dismissedVictories = new WeakSet();
let session, selected = null, choices = [], preview = null, previewInput = null, touchInput = touchScreen.matches;
let busy = false, animationId = 0, coupledButtons = [], planningId = 0, demonstration = null;
let tutorialShowsDestinations = false;
let movingRails = [], hoveredRail = null, railTapTimer, resumed;
const atStart = () => session.current.key === session.initial.key && session.count === 0;
try {
  const saved = !isTutorial && (localStorage.getItem(storageKey) || (oldKey && localStorage.getItem(oldKey)));
  session = new GridSession(puzzle, JSON.parse(saved || 'null'));
  if (saved && !atStart()) resumed = { key: session.current.key, count: session.count };
} catch { session = new GridSession(puzzle); }
const usage = usageCounters(document.documentElement.dataset.goatcounterSite, mode, { alreadySolved: session.solved });

function save() {
  if (isTutorial) return;
  try { localStorage.setItem(storageKey, JSON.stringify(session.serialize())); $('save-status').textContent = t('Partie enregistrée'); }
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
  $('board').innerHTML = trackMarkup(session.model, drawing, namesOnBoard, offsets);
  const engineLength = session.model.definition.stock.find(v => v.powered).length;
  const wagonLength = session.model.definition.stock.find(v => !v.powered).length;
  $('length-legend').textContent = msg`1 unité entre deux traits de voie · Locomotive ${engineLength} u · Wagon ${wagonLength} u`;
  clearTimeout(railTapTimer);
  hoveredRail = null;
  paintRailHighlights();
  framing.refresh();
}


function stockMarkup(vehicle, display = 'play') {
  return vehicleMarkup(vehicle, stockStyle[vehicle.id], { display, selected, busy,
    group: session.groupOf(selected), draggable: !demonstration && !busy && session.logical.poweredGroups.includes(vehicle.group) });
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
    const couplers = busy ? { html: '', buttons: [] } :
      couplerMarkup(vehicles, session.logical, session.couplings.map(({ action }) => action), stockStyle);
    coupledButtons = couplers.buttons;
    $('coupler-layer').innerHTML = couplers.html;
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
  if (demonstration) $('solution-progress').textContent = demonstration.done ? t('Solution terminée. Vous pouvez revenir à votre partie.') : demonstration.step ? msg`Étape ${demonstration.index} / ${demonstration.total} · ${demonstration.step.label}` : t('Préparation de la solution…');
  const solved = session.solved, won = !isTutorial && solved && !busy && (!demonstration || demonstration.done);
  if (!solved) dismissedVictories.delete(session);
  $('victory').hidden = !won || dismissedVictories.has(session);
  document.querySelector('.board-stage').classList.toggle('is-solved', won);
  const railNames = trackNames();
  const goalLabels = isTutorial
    ? [[t('B–A à gauche'), t('Wagons B et A attelés dans le tiroir gauche')], [t('Locomotive à droite'), t('Locomotive revenue sur la voie de droite')]]
    : isCampaign
    ? puzzle.goal.goals.map(({ type, vehicle, segment, order }) => {
      if (type === 'formation') {
        const wagons = order.slice(1).map(id => stockStyle[id].mark).join('–');
        return [msg`Rame ${wagons}`, msg`Locomotive en tête, wagons ${wagons}, sur « ${t(railNames[segment])} »`];
      }
      if (type === 'orderOnSegment') {
        const vehicles = order.map(id => t(stockStyle[id].label)).join(' → ');
        return [vehicles, msg`${vehicles} dans cet ordre sur « ${t(railNames[segment])} »`];
      }
      if (type === 'orderOnRoute') {
        return [t('Ordre sur la boucle'), order.map(id => t(stockStyle[id].label)).join(' → ')];
      }
      const { label } = stockStyle[vehicle];
      const short = t({ W1: 'Bleu', W2: 'Rouge', W3: 'Jaune' }[vehicle] || label);
      return [short, msg`${t(label)} sur « ${t(railNames[segment])} »`];
    })
    : isSchool
    ? [[t('Locomotive'), t('Locomotive revenue à sa position initiale')], [t('Bleu'), t('Wagon bleu sur le bras droit')], [t('Rouge'), t('Wagon rouge sur le bras gauche')]]
    : isBridge
      ? [[t('Locomotive'), t('Locomotive sur la voie principale')], [t('Bleu'), t('Wagon bleu sur l’arc droit')], [t('Rouge'), t('Wagon rouge sur l’arc gauche')]]
      : [[t('Train A'), t('Train A à droite, locomotive en tête')], [t('Train B'), t('Train B à gauche, locomotive en tête')]];
  $('goals').innerHTML = session.goalProgress.map((done, i) => {
    const [label, detail] = goalLabels[i];
    const status = `${detail} · ${done ? t('atteint') : t('à faire')}`;
    return `<div class="goal${done ? ' done' : ''}" role="listitem" title="${escape(status)}"><span class="goal-icon" aria-hidden="true">✓</span><span aria-hidden="true">${escape(label)}</span><span class="sr-only">${escape(status)}</span></div>`;
  }).join('');
  const group = selected && session.logical.groups.get(session.groupOf(selected));
  const reserved = !busy && Boolean(puzzle.wagons) && session.logical.locks.J === 'siding';
  const ends = busy ? 0 : session.current.groups.reduce((mask, g) => mask | g.endpoints, 0);
  const occupiedPoints = session.model.definition.junctions.filter(j => ends & session.grid.junctionBits[j.id]).map(j => j.id);
  if (reserved && !occupiedPoints.includes('J')) occupiedPoints.push('J');
  $('reservation-layer').innerHTML = reservationMarkup(session.model, drawing, occupiedPoints, reserved);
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
  $('route-layer').innerHTML = routeMarkup(drawing, segments);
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
      await animateFrames(duration, () => serial === animationId, progress => {
        const frame = animationScene(leg, progress);
        $('stock-layer').innerHTML = frame.map(v => stockMarkup(v)).join('');
        const focus = frame.find(v => v.id === selected);
        if (!focus) return;
        if (inPortrait()) {
          portrait.reveal(focus.center);
        } else if (wrap.scrollWidth > wrap.clientWidth) {
          const board = $('board'), matrix = board.getScreenCTM();
          if (!matrix) return;
          const x = matrix.a * focus.center.x + matrix.e - board.getBoundingClientRect().left;
          if (x < wrap.scrollLeft + 45) wrap.scrollLeft = x - 45;
          else if (x > wrap.scrollLeft + wrap.clientWidth - 45) wrap.scrollLeft = x - wrap.clientWidth + 45;
        }
      });
    }
    if (serial !== animationId) return false;
    const wasSolved = session.solved;
    session.commit(choice); busy = false; choices = []; showRoute(null);
    if (!demonstrating && !guided) save();
    render();
    if (!demonstrating && !guided) {
      usage?.play(!wasSolved && session.solved);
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
    const wasSolved = session.solved;
    const action = coupledButtons[index]; session.toggle(action); save(); choices = []; render();
    usage?.play(!wasSolved && session.solved);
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
  choices = []; showRoute(null);
  if (!cancelling) save();
  render();
  if (selected && session.groupOf(selected)) select(selected);
  status(cancelling ? t('Manœuvre annulée.') : undoing ? t('Dernière action annulée.') : t('Dernière action rétablie.'));
}
function reset() {
  if (isTutorial) return;
  gestures.cancel();
  if (demonstration) stopSolution();
  animationId++;
  planningId++;
  busy = false;
  session.reset();
  usage?.reset();
  selected = null;
  choices = [];
  showRoute(null);
  save();
  render();
  status(t('Trains remis en place. Cliquez sur un véhicule pour jouer.'));
}

const solutionSpeed = () => $('solution-fast').checked ? 4 : 1;
let solutionCache;
const preparedSolution = () => solutionCache ||= prepareGridSolution(mode, id => drawing.labels?.[id]);
function solutionSteps() {
  const { steps } = preparedSolution();
  $('solution-steps').innerHTML = steps.map((step, i) =>
    `<li data-step="${i}"${demonstration?.index === i + 1 ? ' class="current"' : ''}>${escape(step.label)}</li>`).join('');
  return steps;
}
document.querySelector('.solution-transcript').addEventListener('toggle', event => {
  if (event.target.open && !demonstration) {
    try { solutionSteps(); } catch (error) { $('solution-steps').textContent = t(error.message); }
  }
});
function stopSolution() {
  if (!demonstration) return;
  animationId++; planningId++; busy = false;
  session = demonstration.originalSession; selected = demonstration.originalSelected;
  demonstration = null; choices = []; showRoute(null); render();
  if (selected) select(selected);
  status(t('Votre partie a été restaurée.'));
}
const playbackLabel = run => msg`Solution · ${run.index} / ${run.total} · ${run.step.label}`;
async function showSolution() {
  if (demonstration && !demonstration.done) return;
  gestures.cancel();
  if (demonstration) stopSolution();
  animationId++; planningId++; busy = false;
  const run = { originalSession: session, originalSelected: selected, done: false, index: 0, total: 0, step: null };
  demonstration = run; session = new GridSession(puzzle); selected = null; choices = []; showRoute(null); render();
  status(t('Préparation de la solution…'));
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  if (demonstration !== run) return;
  try {
    const steps = solutionSteps();
    run.total = steps.length;
    const parkingMoves = steps.filter(step => step.parking && step.type === 'move').length;
    const completed = await playSolutionSteps(steps, {
      active: () => demonstration === run,
      speed: solutionSpeed,
      show(step, index) {
        run.index = index + 1;
        run.step = step;
        $('solution-steps').querySelectorAll('li').forEach((li, i) => li.classList.toggle('current', index === i));
        selected = step.vehicle;
        render();
        status(playbackLabel(run));
      },
      move: choice => animate(choice, { demonstrating: true }),
      emphasize(action) {
        const index = coupledButtons.findIndex(candidate => JSON.stringify(candidate) === JSON.stringify(action));
        $('coupler-layer').querySelector(`[data-coupling="${index}"]`)?.classList.add('solution-emphasis');
      },
      couple(action) {
        session.toggle(action);
        render();
      }
    });
    if (!completed) return;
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
  if (gestures.consumeClick(event)) return;
  const railLabel = event.target.closest('[data-rail-label]');
  if (railLabel) {
    if (['touch', 'pen'].includes(event.pointerType) || (!event.pointerType && touchScreen.matches)) {
      setRailHighlight(railLabel);
      railTapTimer = setTimeout(() => setRailHighlight(null), 1000);
    }
    return;
  }
  if (isTutorial) return;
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
const dialog = kind => openPuzzleDialog(kind, { mode, puzzle, inPortrait, hasBridge: Boolean(drawing.tracks[drawing.bridgeTrack ?? 'bridge']) });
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
$('report-button').addEventListener('click', () => dialog('report'));
document.querySelector('.top-links').append(languageButton('text-button language-choice'));
const objectiveButton = $('objective-preview');
const goalView = objectivePreview(objectiveButton, document.querySelector('.board-stage'), () => {
  const layer = $('objective-layer');
  if (layer.hasChildNodes()) return true;
  try {
    const { target } = preparedSolution();
    const vehicles = scene(target.logical, target.placement);
    layer.innerHTML = vehicles.map(vehicle => stockMarkup(vehicle, 'goal')).join('') + couplerMarkup(vehicles, target.logical, [], stockStyle, true).html;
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
    const previousLabels = drawing.labels;
    drawing = inPortrait() ? mobileDrawing : desktopDrawing;
    buildBoard();
    render();
    if (previousLabels !== drawing.labels) {
      if ($('solution-steps').querySelector('[data-step]')) solutionSteps();
      if (demonstration?.step && !demonstration.done) status(playbackLabel(demonstration));
    }
    tutorialView?.refresh();
  }
});
function setRailHighlight(label) {
  clearTimeout(railTapTimer);
  $('board').querySelector('.rail-label.highlighted')?.classList.remove('highlighted');
  label?.classList.add('highlighted');
  hoveredRail = label?.dataset.railLabel ?? null;
  paintRailHighlights();
}
function highlightRail(event, entering) {
  if (event.pointerType !== 'mouse') return;
  const label = event.target.closest('[data-rail-label]');
  if (!label || (event.relatedTarget instanceof Node && label.contains(event.relatedTarget))) return;
  if (entering || hoveredRail === label.dataset.railLabel) setRailHighlight(entering ? label : null);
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
buildBoard(); render();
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
usage?.open();
if (!isTutorial) showLevelUpdate();
