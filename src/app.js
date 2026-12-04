import { t, markup, msg, languageButton } from './i18n.js';
import { puzzles, puzzleById } from './puzzles.js';
import { initialState, applyAction, vehiclePositions, availableCouplings, switchBlocked, goalStatus, isSolved, assertState, clone, pointOnPolyline, nodeCell } from './engine.js';

const $ = (id) => document.getElementById(id);
const escape = (text) => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svgPath = (points) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
const storageKey = 'les-aiguilleurs:v1';
const currentPuzzleId = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
let saved = {}, storageAvailable = true;
try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {}; } catch { saved = {}; storageAvailable = false; }
let puzzle, state, selectedEngine, history = [], moving = null, targets = false, wonBefore = false;

function save() {
  saved[puzzle.id] = { revision: puzzle.revision, state, engine: selectedEngine, history: history.slice(-80), completed: Boolean(saved[puzzle.id]?.completed || isSolved(puzzle, state)), best: saved[puzzle.id]?.best || null };
  if (isSolved(puzzle, state)) saved[puzzle.id].best = Math.min(saved[puzzle.id].best ?? Infinity, state.moves);
  try { localStorage.setItem(storageKey, JSON.stringify(saved)); storageAvailable = true; } catch { storageAvailable = false; }
  $('save-status').textContent = storageAvailable ? t('Progression enregistrée sur cet appareil') : t('Sauvegarde locale indisponible');
}

function loadPuzzle(id, focus = false) {
  stopMovement();
  if (puzzle) save();
  puzzle = puzzleById(id);
  const entry = saved[puzzle.id];
  try {
    if (!entry || entry.revision !== puzzle.revision) throw Error('Nouvelle partie');
    assertState(puzzle, entry.state);
    state = clone(entry.state);
    state.lastMove = null;
    history = Array.isArray(entry.history) ? entry.history.slice(-80).filter(snapshot => { try { return assertState(puzzle, snapshot); } catch { return false; } }) : [];
  } catch { state = initialState(puzzle); history = []; }
  selectedEngine = puzzle.stock[entry?.engine]?.kind === 'engine' ? entry.engine : Object.values(puzzle.stock).find(s => s.kind === 'engine').id;
  wonBefore = isSolved(puzzle, state);
  $('puzzle-kicker').textContent = msg`PUZZLE ${puzzle.number} · MANŒUVRES FERROVIAIRES`;
  $('puzzle-title').textContent = puzzle.title;
  $('puzzle-description').textContent = puzzle.description;
  $('difficulty-dots').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < puzzle.difficulty ? 'on' : ''}"></i>`).join('');
  $('difficulty-dots').setAttribute('aria-label', msg`${puzzle.difficulty} sur 5`);
  $('difficulty-label').textContent = puzzle.difficulty === 2 ? t('De quoi réfléchir') : t('Un beau défi');
  $('targets-toggle').textContent = puzzle.id === 'croisement' ? t('Zones d’arrivée') : t('Repères d’arrivée');
  buildBoard();
  render();
  setStatus(msg`Locomotive ${selectedEngine} aux commandes. Maintenez Avancer ou Reculer pour manœuvrer.`);
  save();
  if (focus) $('puzzle-title').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  document.title = `${puzzle.title} · ${t('Les Aiguilleurs')}`;
}

function preview(p) {
  const paths = p.network.edges.map(edge => svgPath(edge.points));
  const engine = p.initial.find(g => g.parts.some(part => p.stock[part.id].kind === 'engine'));
  const pt = p.graph.cells[engine.cells[Math.floor(engine.cells.length / 2)]];
  return `<svg class="card-preview" viewBox="0 0 1100 510" preserveAspectRatio="none" aria-hidden="true">${paths.map(d => `<path d="${d}" fill="none" stroke="#a0b09b" stroke-width="13"/>`).join('')}<rect x="${pt.x - 35}" y="${pt.y - 28}" width="70" height="56" rx="8" fill="#728f77"/></svg>`;
}

function renderSidebar() {
  $('progress-count').textContent = `${puzzles.filter(p => saved[p.id]?.completed || (p.id === puzzle.id && isSolved(puzzle, state))).length} / ${puzzles.length}`;
  $('puzzle-list').innerHTML = puzzles.map(p => `<button class="puzzle-card ${p.id === puzzle.id ? 'active' : ''}" data-puzzle="${p.id}" ${p.id === puzzle.id ? 'aria-current="page"' : ''}><span class="card-top"><span>${p.number}</span><span class="card-state">${saved[p.id]?.completed ? t('RÉSOLU ✓') : p.id === puzzle.id ? t('EN COURS') : t('À EXPLORER')}</span></span><strong>${p.title}</strong>${preview(p)}<span class="card-tags">${p.tags.map(t => `<span>${t}</span>`).join('')}</span></button>`).join('');
}

function buildBoard() {
  const { graph } = puzzle;
  let rails = '', sleepers = '';
  for (const edge of puzzle.network.edges) {
    const points = edge.points;
    const d = svgPath(points);
    rails += `<path d="${d}" fill="none" stroke="#10272d" stroke-width="15" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#80948a" stroke-width="11" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#203a40" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`;
    const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
    for (let distance = 9; distance < length; distance += 14) {
      const p = pointOnPolyline(points, distance / length), q = pointOnPolyline(points, Math.min(1, (distance + 1) / length));
      const angle = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
      sleepers += `<path d="M0,-10 L0,10" stroke="#536e67" stroke-width="3.5" transform="translate(${p.x},${p.y}) rotate(${angle})"/>`;
    }
  }
  const buffers = puzzle.network.nodes.filter(n => !n.switch && graph.cells[nodeCell(n.id)].neighbors.length === 1).map(node => {
    const near = graph.cells[graph.cells[nodeCell(node.id)].neighbors[0]];
    const angle = Math.atan2(near.y - node.y, near.x - node.x) * 180 / Math.PI;
    return `<g transform="translate(${node.x},${node.y}) rotate(${angle})"><path d="M0,-14V14" stroke="#a6b69b" stroke-width="5"/><path d="M-2,-14V14" stroke="#253e3b" stroke-width="2"/></g>`;
  }).join('');
  const annotations = puzzle.network.annotations.map(a => a.kind === 'place' ? `<text class="place-label" x="${a.x}" y="${a.y}">${a.title}</text>` : `<g transform="translate(${a.x},${a.y})"><text class="annotation-title" y="0">${a.title}</text><text class="annotation-text" y="19">${a.text}</text></g>`).join('');
  const controls = puzzle.network.nodes.filter(n => n.switch).map(node => {
    const x = node.x + (node.labelOffset?.x || 0), y = node.y + (node.labelOffset?.y || 55);
    return `<path d="M${node.x},${node.y + 13} L${x},${y - 19}" stroke="#618679" stroke-width="1" stroke-dasharray="2 4"/><circle cx="${node.x}" cy="${node.y}" r="4" fill="#b2cfb3"/><g class="switch-button" data-switch="${node.id}" tabindex="0" role="button" aria-label="${escape(msg`Changer l’aiguillage ${node.id}`)}"><title>${escape(msg`Aiguillage ${node.id} · cliquez pour changer`)}</title><circle cx="${x}" cy="${y}" r="28" fill="transparent" pointer-events="all"/><circle class="switch-control" cx="${x}" cy="${y}" r="19"/><text class="switch-letter" x="${x}" y="${y}">${node.id}</text></g>`;
  }).join('');
  const bridge = puzzle.id === 'pont' ? '<path d="M351 93 351 144 M468 93 468 144" stroke="#8caa95" stroke-width="7"/><path d="M351 92 468 92 M351 144 468 144" stroke="#67887a" stroke-width="3"/>' : '';
  $('board').innerHTML = `<defs><pattern id="survey-dots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".65" fill="#87a497" opacity=".1"/></pattern></defs><rect width="1100" height="510" fill="url(#survey-dots)"/><g>${sleepers}</g><g>${rails}</g><g id="switch-routes"></g><g>${buffers}${bridge}${annotations}</g><g id="target-marks"></g><g id="stock-layer"></g><g id="switch-controls">${controls}</g>`;
}

function stockShape(position, stock, ghost = false) {
  const points = position.cells.map(id => puzzle.graph.cells[id]);
  const center = pointOnPolyline(points, .5);
  const before = pointOnPolyline(points, .45), after = pointOnPolyline(points, .55);
  let angle = Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI;
  const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
  const average = length / (points.length - 1);
  const inset = Math.min(.25, Math.max(0, (16 - average / 2) / length));
  const body = [pointOnPolyline(points, inset), ...points.slice(1, -1), pointOnPolyline(points, 1 - inset)];
  const d = svgPath(body);
  if (ghost) return `<path class="target-mark" d="${d}" stroke="${stock.color}"/>`;
  const engine = stock.kind === 'engine';
  const selected = engine && stock.id === selectedEngine;
  const nose = pointOnPolyline(points, position.reversed ? .12 : .88);
  const noseAngle = angle + (position.reversed ? 180 : 0);
  if (angle > 90 || angle < -90) angle += 180;
  const label = stock.mark;
  return `<g class="stock-svg ${engine ? 'engine' : 'wagon'} ${selected ? 'selected' : ''}" data-vehicle="${stock.id}" tabindex="0" role="button" aria-label="${escape(stock.label)}${selected ? t(', sélectionnée') : ''}"><title>${escape(stock.label)}${engine ? t(' · sélectionner') : ''}</title><path class="stock-body-outline" d="${d}"/><path class="stock-body" d="${d}" stroke="${engine ? '#dbe4d7' : stock.color}"/>${engine ? `<g transform="translate(${nose.x},${nose.y}) rotate(${noseAngle})"><path d="M-3 -7 4 0 -3 7Z" fill="${stock.color}" stroke="#476b57" stroke-width=".6"/></g>` : ''}<text class="stock-label" transform="translate(${center.x},${center.y}) rotate(${angle})">${label}</text>${selected ? `<text class="powered-indicator" x="${center.x}" y="${center.y + 36}">${t('AUX COMMANDES')}</text>` : ''}</g>`;
}

function renderBoard() {
  const positions = vehiclePositions(puzzle, state);
  $('stock-layer').innerHTML = Object.entries(positions).map(([id, pos]) => stockShape(pos, puzzle.stock[id])).join('');
  let routes = '';
  for (const node of puzzle.network.nodes.filter(n => n.switch)) {
    const sw = node.switch;
    const getNear = (edgeId) => {
      const edge = puzzle.graph.edges[edgeId];
      const path = edge.from === node.id ? edge.path.slice(0, 4) : edge.path.toReversed().slice(0, 4);
      return path.map(id => puzzle.graph.cells[id]);
    };
    routes += `<path d="${svgPath([...getNear(sw.stem).reverse(), ...getNear(state.switches[node.id]).slice(1)])}" stroke="#afd2a5" stroke-width="3" fill="none" stroke-linejoin="round" opacity=".85"/>`;
    const el = document.querySelector(`[data-switch="${node.id}"]`);
    el.classList.toggle('blocked', switchBlocked(puzzle, state, node.id));
    el.setAttribute('aria-label', msg`Aiguillage ${node.id}, voie ${t(state.switches[node.id])}. ${switchBlocked(puzzle, state, node.id) ? t('Occupé, dégagez-le avant de le changer.') : t('Activer pour changer.')}`);
  }
  $('switch-routes').innerHTML = routes;
  let ghosts = '';
  if (targets) {
    if (puzzle.id === 'croisement') ghosts = `<rect x="65" y="305" width="335" height="80" rx="12" stroke="#e9a365" stroke-dasharray="6 7" fill="none" opacity=".5"/><text class="annotation-text" x="230" y="290">${t('ARRIVÉE DU TRAIN B')}</text><rect x="600" y="305" width="435" height="80" rx="12" stroke="#67b9ae" stroke-dasharray="6 7" fill="none" opacity=".5"/><text class="annotation-text" x="820" y="290">${t('ARRIVÉE DU TRAIN A')}</text>`;
    else ghosts = puzzle.goals.filter(g => g.type === 'position').map(g => stockShape({ cells: g.cells }, puzzle.stock[g.vehicle], true)).join('');
  }
  $('target-marks').innerHTML = ghosts;
}

function render() {
  renderBoard();
  const current = state.groups.find(g => g.parts.some(p => p.id === selectedEngine));
  $('engine-picker').innerHTML = Object.values(puzzle.stock).filter(s => s.kind === 'engine').map(s => `<button class="engine-button ${s.id === selectedEngine ? 'active' : ''}" data-engine="${s.id}" aria-pressed="${s.id === selectedEngine}"><span class="engine-color" style="--stock:${s.color}"></span>${puzzle.id === 'croisement' ? t(s.label) : t('Locomotive')}</button>`).join('');
  $('consist').innerHTML = current.parts.map((p, i) => `${i ? `<button class="cut-button" data-cut="${i}" aria-label="${escape(msg`Dételer entre ${puzzle.stock[current.parts[i - 1].id].mark} et ${puzzle.stock[p.id].mark}`)}" title="${escape(t('Dételer ici'))}"><span>✂</span></button>` : ''}<span class="stock-chip ${puzzle.stock[p.id].kind}" style="--stock:${puzzle.stock[p.id].color}">${puzzle.stock[p.id].kind === 'engine' ? '<span class="chip-engine-icon"></span>' : ''}${puzzle.stock[p.id].mark}</span>`).join('');
  const candidates = availableCouplings(puzzle, state, selectedEngine);
  $('couple-actions').innerHTML = candidates.length ? candidates.map(c => `<button class="couple-button" data-couple="${c.end}">${escape(msg`Atteler ${puzzle.stock[c.vehicle].mark}`)}</button>`).join('') : `<span class="couple-empty">${t('Rapprochez un véhicule pour l’atteler.')}</span>`;
  $('move-count').textContent = state.moves;
  $('move-plural').textContent = state.moves === 1 ? '' : 's';
  $('undo').disabled = history.length === 0;
  const goals = goalStatus(puzzle, state);
  $('goals').innerHTML = goals.map(g => `<div class="goal ${g.done ? 'done' : ''}"><span class="goal-icon" aria-hidden="true">✓</span><span>${g.done ? `<span class="sr-only">${t('Objectif atteint : ')}</span>` : ''}${g.label}</span></div>`).join('');
  const solved = goals.every(g => g.done);
  $('victory').hidden = !solved;
  if (solved) {
    $('victory-text').textContent = msg`Puzzle résolu en ${state.moves} manœuvre${state.moves > 1 ? 's' : ''}. Tous les véhicules sont à bon port.`;
    $('next-puzzle').textContent = puzzle.id === puzzles.at(-1).id ? t('Revenir au croisement') : t('Le puzzle suivant');
    if (!wonBefore) {
      wonBefore = true;
      stopMovement();
      setStatus(t('Bien joué ! Les objectifs sont tous atteints.'), 'success');
      save();
      renderSidebar();
    }
  } else wonBefore = false;
}

function setStatus(message, kind = '') {
  $('status').textContent = message;
  $('status').parentElement.className = `board-status ${kind}`;
  $('status-mark').textContent = kind === 'warning' ? '!' : kind === 'success' ? '✓' : 'i';
}

function perform(action, message) {
  stopMovement();
  const result = applyAction(puzzle, state, action);
  if (!result.ok) { setStatus(t(result.reason), 'warning'); return false; }
  history.push(clone(state));
  history = history.slice(-120);
  state = result.state;
  save(); render();
  if (message) setStatus(message, 'success');
  renderSidebar();
  return true;
}

function beginMovement(direction) {
  if (moving || $('info-dialog').open) return;
  const before = clone(state);
  let started = false;
  const tick = () => {
    const result = applyAction(puzzle, state, { type: 'move', engine: selectedEngine, direction });
    if (!result.ok) { stopMovement(); setStatus(t(result.reason), 'warning'); return false; }
    if (!started) { history.push(before); history = history.slice(-120); started = true; }
    state = result.state;
    save(); render();
    if (isSolved(puzzle, state)) { stopMovement(); setStatus(t('Bien joué ! Les objectifs sont tous atteints.'), 'success'); return false; }
    setStatus(msg`Locomotive ${selectedEngine} · ${direction === 1 ? t('marche avant') : t('marche arrière')}. Relâchez pour arrêter.`);
    return true;
  };
  moving = { direction, timer: null };
  $(direction === 1 ? 'forward' : 'reverse').classList.add('running');
  if (tick() && moving) moving.timer = setInterval(tick, 145);
}

function stopMovement() {
  if (!moving) return;
  clearInterval(moving.timer);
  moving = null;
  $('forward').classList.remove('running');
  $('reverse').classList.remove('running');
  if (state) { state = applyAction(puzzle, state, { type: 'stop' }).state; save(); }
  if (state) setStatus(msg`Locomotive ${selectedEngine} à l’arrêt. À vous de choisir la prochaine manœuvre.`);
}

function selectEngine(id) {
  stopMovement(); selectedEngine = id; render(); save();
  setStatus(msg`Locomotive ${id} sélectionnée. Le petit chevron sur la locomotive indique l’avant.`);
}

function undo() {
  stopMovement();
  if (!history.length) return;
  state = history.pop(); state.lastMove = null;
  save(); render(); renderSidebar(); setStatus(t('Dernière action annulée.'));
}

function showDialog(kind) {
  stopMovement();
  if (kind === 'reset') {
    $('dialog-content').innerHTML = markup`<h2>Repartir à zéro ?</h2><p>Les trains retrouveront leur position de départ et l’historique sera effacé.</p>`;
    $('dialog-done').textContent = t('Recommencer');
    $('dialog-done').dataset.action = 'reset';
  } else if (kind === 'rules') {
    $('dialog-content').innerHTML = markup`<h2>${puzzle.title}</h2><ul>${puzzle.rules.map(rule => markup`<li>${rule}</li>`).join('')}</ul><p>Une manœuvre correspond à un appui continu sur Avancer ou Reculer. Les attelages et les changements d’aiguillage ne sont pas comptés comme des déplacements.</p><p class="source-note">${puzzle.note}<br><a href="${puzzle.source}" target="_blank" rel="noopener">Voir l’énoncé d’origine : ${puzzle.sourceTitle}</a></p>`;
    $('dialog-done').textContent = t('C’est parti');
    delete $('dialog-done').dataset.action;
  } else {
    $('dialog-content').innerHTML = markup`<h2>À vous la manœuvre.</h2><div class="help-step"><span>01</span><p><strong>Prenez les commandes.</strong> Cliquez sur une locomotive ou choisissez-la sous le plateau. Son petit chevron indique l’avant.</p></div><div class="help-step"><span>02</span><p><strong>Avancez à votre rythme.</strong> Maintenez Avancer ou Reculer, puis relâchez pour arrêter. Un appui bref fait un petit pas. Les touches gauche et droite fonctionnent aussi.</p></div><div class="help-step"><span>03</span><p><strong>Choisissez la voie.</strong> Cliquez sur les pastilles A, B ou C. La voie ouverte est éclairée en vert. Dégagez l’aiguillage avant de le changer.</p></div><div class="help-step"><span>04</span><p><strong>Composez votre convoi.</strong> Au contact d’un wagon, cliquez sur Atteler. Pour le laisser sur place, cliquez sur les ciseaux entre deux véhicules sous le plateau.</p></div><p>Annuler revient sur toute votre dernière manœuvre. Les repères d’arrivée et les objectifs vous aident à retrouver les emplacements exacts. Sur petit écran, faites défiler le plan horizontalement.</p>`;
    $('dialog-done').textContent = t('C’est parti');
    delete $('dialog-done').dataset.action;
  }
  $('info-dialog').showModal();
}

$('puzzle-list').addEventListener('click', event => {
  const card = event.target.closest('[data-puzzle]');
  if (card?.dataset.puzzle === 'croisement') location.href = './index.html';
  else if (card && card.dataset.puzzle !== puzzle.id) location.hash = card.dataset.puzzle;
});
$('engine-picker').addEventListener('click', event => { const b = event.target.closest('[data-engine]'); if (b) selectEngine(b.dataset.engine); });
$('consist').addEventListener('click', event => { const b = event.target.closest('[data-cut]'); if (b) perform({ type: 'uncouple', engine: selectedEngine, at: Number(b.dataset.cut) }, t('Attelage détaché. Les véhicules sans locomotive restent sur place.')); });
$('couple-actions').addEventListener('click', event => { const b = event.target.closest('[data-couple]'); if (b) perform({ type: 'couple', engine: selectedEngine, end: Number(b.dataset.couple) }, t('Véhicules attelés. Vous pouvez manœuvrer le convoi.')); });

function boardActivate(event) {
  const sw = event.target.closest('[data-switch]');
  if (sw) { perform({ type: 'switch', node: sw.dataset.switch }, msg`Aiguillage ${sw.dataset.switch} changé. La voie ouverte est éclairée en vert.`); return; }
  const stock = event.target.closest('[data-vehicle]');
  if (stock) {
    if (puzzle.stock[stock.dataset.vehicle].kind === 'engine') selectEngine(stock.dataset.vehicle);
    else {
      const group = state.groups.find(g => g.parts.some(p => p.id === stock.dataset.vehicle));
      const engine = group.parts.find(p => puzzle.stock[p.id].kind === 'engine');
      if (engine) selectEngine(engine.id);
      else setStatus(t('Ce wagon n’a pas de moteur. Approchez une locomotive pour l’atteler.'));
    }
  }
}
$('board').addEventListener('click', boardActivate);
$('board').addEventListener('keydown', event => { if ((event.key === 'Enter' || event.key === ' ') && event.target.closest('[role="button"]')) { event.preventDefault(); boardActivate(event); } });
for (const [id, direction] of [['forward', 1], ['reverse', -1]]) {
  const button = $(id);
  button.addEventListener('pointerdown', event => { if (event.button !== 0) return; event.preventDefault(); button.setPointerCapture(event.pointerId); beginMovement(direction); });
  button.addEventListener('pointerup', stopMovement);
  button.addEventListener('pointercancel', stopMovement);
  button.addEventListener('lostpointercapture', stopMovement);
  button.addEventListener('click', event => { if (event.detail === 0) { beginMovement(direction); stopMovement(); } });
}
$('stop').addEventListener('click', () => { stopMovement(); setStatus(t('Locomotive à l’arrêt.')); });
$('undo').addEventListener('click', undo);
$('reset').addEventListener('click', () => showDialog('reset'));
$('targets-toggle').addEventListener('click', () => { targets = !targets; $('targets-toggle').setAttribute('aria-pressed', String(targets)); renderBoard(); });
$('help-button').addEventListener('click', () => showDialog('help'));
$('rules-button').addEventListener('click', () => showDialog('rules'));
$('close-dialog').addEventListener('click', () => $('info-dialog').close());
$('dialog-done').addEventListener('click', () => {
  if ($('dialog-done').dataset.action === 'reset') { history = []; state = initialState(puzzle); save(); render(); renderSidebar(); setStatus(t('Trains remis en place. À vous de jouer.')); }
  $('info-dialog').close();
});
$('info-dialog').addEventListener('click', event => { if (event.target === $('info-dialog')) { const r = event.target.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) event.target.close(); } });
$('next-puzzle').addEventListener('click', () => { location.hash = puzzles[(puzzles.findIndex(p => p.id === puzzle.id) + 1) % puzzles.length].id; });
document.addEventListener('keydown', event => {
  if ($('info-dialog').open || event.target.closest('input,textarea,select,[contenteditable=true]')) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); undo(); return; }
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); if (!event.repeat) beginMovement(event.key === 'ArrowRight' ? 1 : -1); }
  if (event.key === ' ' && (moving || event.target === document.body)) { event.preventDefault(); stopMovement(); }
});
document.addEventListener('keyup', event => { if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') stopMovement(); });
window.addEventListener('blur', stopMovement);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopMovement(); });
window.addEventListener('pagehide', () => { stopMovement(); if (state) save(); });
window.addEventListener('hashchange', () => { if (currentPuzzleId() === 'croisement') location.href = './index.html'; else { loadPuzzle(currentPuzzleId(), true); renderSidebar(); } });
document.querySelector('.top-links').append(languageButton('text-button language-choice'));
loadPuzzle('pont');
renderSidebar();
