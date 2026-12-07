import test from 'node:test';
import assert from 'node:assert/strict';
import { GridSession, projectGrid } from '../presentation/grid-session.js';
import { bridgeExactFinish, demonstrationEndsAllowed, gridCatalog } from '../model/grid-catalog.js';
import { crossingFinish, crossingPuzzle } from '../model/crossings.js';
import { tutorialFinish } from '../model/tutorial.js';
import { formationPuzzle, formationTargets, initialFormation } from '../model/train-formation.js';
import { shortestGridRoute } from '../model/grid-search.js';
import { compileGridGoal } from '../model/grid-goal.js';
import { graduationGrid } from '../model/grid.js';
import { buffer, turnout, compileNetwork } from '../model/network.js';
import { prepareGridSolution } from '../presentation/grid-solution.js';
import { gridSolutions } from '../model/grid-solutions.js';
import { yardPreview } from '../model/yard-preview.js';
import { hasShortTurnoutLoop } from '../scripts/formation-audit.mjs';
import { animationScene, scene, drawingFor, portraitDrawing, stockDrawing, bridgeDrawing } from '../presentation/scene.js';
import { atDistance, railEdges } from '../presentation/rail-geometry.js';
import { validateDrawing, bodyCollisions } from '../presentation/safety.js';

const same = (a, b) => a.every(v => ['front', 'rear'].every(end => {
  const p = b.find(w => w.id === v.id)[end];
  return Math.hypot(p.x - v[end].x, p.y - v[end].y) < 1e-6;
}));

function assertTurnoutRails(definition, drawing) {
  for (const junction of definition.junctions.filter(j => j.kind === 'turnout')) {
    const portRails = port => {
      const segment = definition.segments.find(s => [s.from, s.to].some(e => e.junction === junction.id && e.port === port));
      const rails = railEdges(drawing.tracks[segment.id]);
      return segment.from.junction === junction.id ? rails : rails.toReversed().map(rail => rail.toReversed());
    };
    for (const mode of junction.modes) for (const route of mode.routes) {
      const [incoming, outgoing] = route.ports.map(portRails);
      incoming.forEach((rail, i) => {
        const other = outgoing[1 - i], a = rail[0], b = other[0];
        assert(Math.hypot(a.x - b.x, a.y - b.y) < .02, `${junction.id} · rails décalés`);
        // Check a visible part of each rail. A tight bend can send the inner
        // rail backwards even when the centreline tangent is correct.
        const pa = atDistance(rail, 1), pb = atDistance(other, 1);
        const dx = pa.x - a.x, dy = pa.y - a.y, ex = pb.x - b.x, ey = pb.y - b.y;
        const alignment = (dx * ex + dy * ey) / (Math.hypot(dx, dy) * Math.hypot(ex, ey));
        assert(alignment < Math.cos(173 * Math.PI / 180), `${junction.id} · rails non tangents`);
      });
    }
  }
}

for (const [mode, puzzle] of Object.entries(gridCatalog)) {
  test(`${mode} · rejeu de la solution sur la grille et continuité du dessin`, () => {
    const s = new GridSession(puzzle);
    const drawing = drawingFor(puzzle);
    assert(validateDrawing(s.model, drawing));
    assertTurnoutRails(s.model.definition, drawing);
    const { steps, target } = prepareGridSolution(mode);
    const replayManeuvers = gridSolutions[mode].replayManeuvers ?? gridSolutions[mode].maneuvers;
    for (const [index, step] of steps.entries()) {
      if (step.parking) {
        assert(s.solved);
        if (!steps[index - 1].parking) assert.equal(s.count, replayManeuvers);
      }
      if (step.type === 'coupling') {
        const before = scene(s.logical, s.placement, drawing);
        s.toggle(step.action);
        assert(same(before, scene(s.logical, s.placement, drawing)));
        continue;
      }
      const { choice } = step;
      assert(s.plan(step.vehicle).choices.some(target => target.endKey === choice.endKey));
      for (const leg of choice.legs) {
        assert(Object.values(leg.from.placement).every(Number.isSafeInteger));
        assert(Object.values(leg.to.placement).every(Number.isSafeInteger));
        assert(same(animationScene(leg, 0, drawing), scene(leg.from.logical, leg.from.placement, drawing)));
        assert(same(animationScene(leg, 1, drawing), scene(leg.to.logical, leg.to.placement, drawing)));
        for (let frame = 0; frame <= 48; frame++) {
          assert.deepEqual(bodyCollisions(animationScene(leg, frame / 48, drawing), stockDrawing.outlineWidth + .01), [],
            `${mode} · ${step.label} · image ${frame}`);
        }
      }
      s.commit(choice);
    }
    assert(s.solved);
    assert.deepEqual(target.logical.state, s.logical.state);
    assert.deepEqual(target.placement, s.placement);
    if (puzzle.wagons) assert.equal(s.current.key, crossingFinish(s.grid, puzzle, { atBuffers: true })[0].key);
    if (mode === 'bridge') assert.equal(s.current.key, bridgeExactFinish(s.grid, s.initial).key);
    if (mode === 'tutorial') assert.equal(s.current.key, tutorialFinish(s.grid).key);
    if (mode.startsWith('school')) {
      const start = scene(s.project(s.initial).logical, s.project(s.initial).placement, drawing);
      const end = scene(s.logical, s.placement, drawing);
      for (const [from, to] of [['L', 'L'], ['X', 'Y'], ['Y', 'X']]) {
        const a = start.find(vehicle => vehicle.id === from).center, b = end.find(vehicle => vehicle.id === to).center;
        assert(Math.hypot(a.x - b.x, a.y - b.y) < 1e-6);
      }
    }
    assert(demonstrationEndsAllowed(s.grid, puzzle, s.current));
    assert.equal(s.count, replayManeuvers + steps.filter(step => step.parking && step.type === 'move').length);
    assert(new GridSession(puzzle, s.serialize()).solved);
    for (const step of steps.filter(step => step.parking)) s.undo();
    s.undo();
    assert(!s.solved);
  });
}

for (const mode of Object.keys(gridCatalog)) {
  test(`${mode} · le cadrage portrait contient le circuit et préserve le rejeu`, () => {
    const puzzle = gridCatalog[mode], session = new GridSession(puzzle);
    const drawing = portraitDrawing(puzzle);
    assert(validateDrawing(session.model, drawing));
    assertTurnoutRails(session.model.definition, drawing);
    const [left, top, width, height] = drawing.viewBox;
    const contains = ({ x, y }) => x > left + stockDrawing.outlineWidth && x < left + width - stockDrawing.outlineWidth &&
      y > top + stockDrawing.outlineWidth && y < top + height - stockDrawing.outlineWidth;
    assert(Object.values(drawing.tracks).flat().every(contains));
    for (const step of prepareGridSolution(mode).steps) {
      if (step.type !== 'move') continue;
      for (const leg of step.choice.legs) for (let frame = 0; frame <= 48; frame++) {
        const vehicles = animationScene(leg, frame / 48, drawing);
        assert(vehicles.every(vehicle => vehicle.points.every(contains)));
        assert.deepEqual(bodyCollisions(vehicles, stockDrawing.outlineWidth + .01), []);
      }
    }
  });
}

test('Pont · les trois tronçons de la boucle partagent le même cercle', () => {
  const { left, bridge, right } = bridgeDrawing.tracks;
  const bottom = left[0], top = atDistance(bridge, bridgeDrawing.unit / 2);
  const radius = (bottom.y - top.y) / 2, centerY = top.y + radius;
  assert(Math.abs(top.x - bottom.x) < 1e-6);
  for (const point of [...left, ...bridge, ...right]) {
    assert(Math.abs(Math.hypot(point.x - bottom.x, point.y - centerY) - radius) < 1e-6);
  }
  assert.equal(bridgeDrawing.junctionAngles.J, 0);
});

test('Trois circuits gardent leurs voies portrait et pivotent d’un quart de tour en paysage', () => {
  for (const id of ['echange-sur-un-y', 'triangle-deux-wagons', 'losange-rebroussements']) {
    const puzzle = gridCatalog[id];
    const desktop = drawingFor(puzzle), portrait = portraitDrawing(puzzle, desktop);
    for (const [segment, points] of Object.entries(portrait.tracks)) {
      assert.deepEqual(desktop.tracks[segment], points.map(({ x, y }) => ({ x: -y, y: x })), id);
    }
    const points = Object.values(desktop.tracks).flat();
    const width = Math.max(...points.map(({ x }) => x)) - Math.min(...points.map(({ x }) => x));
    const height = Math.max(...points.map(({ y }) => y)) - Math.min(...points.map(({ y }) => y));
    assert(width > height * 1.5, id);
  }
});

test('Grand évitement · deux véhicules peuvent dégager les deux branches sans contact de caisse', () => {
  const s = new GridSession(gridCatalog['grand-evitement']), { grid } = s;
  const { L, W1, W2, W3 } = grid.stockIndex;
  const convoi = grid.onTrack('lower', 1, 1, [L, W2]);
  s.current = grid.state([convoi, grid.onTrack('upper', 1, 2, [W1]), grid.onTrack('upper', 1, 1, [W3])]);
  s.updateProjection();
  const turn = [...grid.moves(s.current, convoi)].find(candidate => candidate.moved.cells.at(-1) === grid.lines.lower.at(-1));
  assert(turn);
  const [leg] = s.choice([turn], 'L').legs;
  for (let frame = 0; frame <= 48; frame++) {
    assert.deepEqual(bodyCollisions(animationScene(leg, frame / 48, drawingFor(s.puzzle)), stockDrawing.outlineWidth + .01), []);
  }
});

test('Croisement d’introduction · garage minimal et solution optimale', () => {
  const puzzle = gridCatalog['crossing-one'];
  const { grid } = new GridSession(puzzle);
  const find = puzzle => {
    const s = new GridSession(puzzle), targets = crossingFinish(s.grid, puzzle);
    return shortestGridRoute(s.grid, s.initial, layout => targets.some(g => g.key === layout.key), { targets });
  };
  assert.equal(grid.lines.siding.length, 2);
  assert.equal(find(crossingPuzzle(1, grid.lines.west.length, grid.lines.east.length, 1, 1)).status, 'exhausted');
  assert.equal(find(puzzle).maneuvers, gridSolutions['crossing-one'].maneuvers);
});

test('Un objectif d’attelage peut être atteint sans déplacer les véhicules', () => {
  const { grid, initial } = new GridSession(gridCatalog['crossing-one']);
  const goal = compileGridGoal(grid, { type: 'chain', engine: 'LA', order: ['LA', 'A1'] });
  const detached = grid.bare(initial);
  assert(goal.matches(initial));
  assert(!goal.matches(detached));

  const waiting = shortestGridRoute(grid, initial, goal.matches);
  assert.equal(waiting.status, 'solved');
  assert.equal(waiting.maneuvers, 0);
  assert.deepEqual(waiting.steps, []);

  const coupling = shortestGridRoute(grid, detached, goal.matches);
  assert.equal(coupling.status, 'solved');
  assert.equal(coupling.maneuvers, 0);
  assert.deepEqual(coupling.steps.map(step => step.type), ['couple']);
  assert(goal.matches(coupling.steps[0].state));
});

// The six-wagon minimum uses an offline two-frontier search with pair symmetry.
for (const mode of Object.keys(gridCatalog).filter(mode => mode !== yardPreview.id && !gridCatalog[mode].wagons)) {
  test(`${mode} · optimalité sans utiliser la trace enregistrée`, () => {
    const s = new GridSession(gridCatalog[mode]), { grid } = s;
    const contract = s.puzzle.goal.goals.find(goal => goal.type === 'formation');
    const targets = contract ? formationTargets(grid, contract) : mode === 'tutorial' ? [tutorialFinish(grid)] : [];
    const result = shortestGridRoute(grid, s.initial, s.goal.matches, { targets });
    assert.equal(result.status, 'solved');
    assert.equal(result.maneuvers, gridSolutions[mode].maneuvers);
  });
}

test('La cour des six wagons utilise toutes ses voies et garde ses aiguillages dégagés à l’arrivée', () => {
  const { grid } = new GridSession(yardPreview);
  assert(!hasShortTurnoutLoop(grid));
  const used = new Set(prepareGridSolution(yardPreview.id).steps.flatMap(step =>
    step.choice?.legs.flatMap(leg => leg.action.walk.map(section => section.segment)) || []));
  assert.deepEqual([...used].sort(), yardPreview.definition.segments.map(segment => segment.id).sort());
});

test('Échange sur un Y · le contrat accepte le rangement libre et le rejeu montre l’échange exact', () => {
  const mode = 'echange-sur-un-y', { grid, goal, initial } = new GridSession(gridCatalog[mode]);
  const layout = (engine, blue) => grid.state([
    grid.onTrack('v1', 1, engine, [grid.stockIndex.L]),
    grid.onTrack('v1', 1, blue, [grid.stockIndex.W1]),
    grid.onTrack('v3', 1, 0, [grid.stockIndex.W2]),
    grid.onTrack('v2', 1, 2, [grid.stockIndex.W3])
  ]);
  for (const [state, solved] of [[layout(1, 0), true], [layout(0, 1), false]]) {
    assert.equal(goal.matches(state), solved);
    assert.equal(goal.progress(state).at(-1), solved);
  }
  const { target } = prepareGridSolution(mode);
  const finish = grid.fromPlacement(target.logical, target.placement);
  assert.deepEqual(initial.groups[0].members.map(Math.abs), [grid.stockIndex.L, grid.stockIndex.W1]);
  assert.equal(finish.groups[0].key, initial.groups[0].key);
  const cells = grid.bare(finish).groups.map(group => group.cells[0]);
  assert.deepEqual(cells, [grid.lines.v1[2], grid.lines.v1[1], grid.lines.v3.at(-1), grid.lines.v2.at(-1)]);
  assert.deepEqual(initial.groups.slice(1).map(group => group.cells[0]), [grid.lines.v2.at(-1), grid.lines.v3.at(-1)]);
});

test('Pont à trois wagons · le contrat lit la boucle à partir du pont dans le sens horaire', () => {
  const mode = 'pont-trois-wagons', { grid, goal, initial } = new GridSession(gridCatalog[mode]);
  const { L, W1, W2, W3 } = grid.stockIndex;
  const engine = grid.onTrack('left', 1, 0, [L]);
  const blue = grid.onTrack('left', 1, 2, [W1]);
  const red = grid.onTrack('right', 1, 1, [W2]);
  const yellow = grid.onTrack('base', 1, 1, [W3]);
  assert(goal.matches(grid.state([engine, blue, red, yellow])));
  const swapped = grid.state([engine, grid.group([W1], red.cells), grid.group([W2], blue.cells), yellow]);
  assert.deepEqual(goal.progress(swapped), [true, false]);
  const underBridge = grid.group([L], [grid.lines.bridge[0], grid.lines.right[0]]);
  assert.deepEqual(goal.progress(grid.state([underBridge, blue, red, yellow])), [true, false]);
  assert.equal(initial.groups[3].cells[0], grid.lines.left.at(-1));

  const { target } = prepareGridSolution(mode);
  const finish = grid.bare(grid.fromPlacement(target.logical, target.placement));
  assert.deepEqual(finish.groups.map(group => group.cells.map(Math.abs).toSorted((a, b) => a - b)), [
    [grid.lines.left[0], grid.lines.right.at(-1)], [grid.lines.left.at(-1)], [grid.lines.right[0]], [grid.lines.base.at(-1)]
  ]);
});

test('Les nouveaux objectifs garent le matériel aux repères du rejeu', () => {
  const parked = {
    'grand-evitement': [['right', 0], ['upper', 1], ['lower', 2], ['left', 1]],
    'tiroirs-decales': [['b', 1], ['c', 2], ['d', 2], ['a', 1]],
    'echange-voie-centrale': [['v5', 3], ['v2', 1], ['v1', 1], ['v4', 2]],
    'tiroirs-en-chaine': [['b', 1], ['e', 1], ['c', 2], ['a', 1]],
    'triangle-rebroussement': [['mj', 1], ['b', 0], ['c', 2], ['a', 1]],
    'triangle-compact': [['b', 0], ['mj', 1], ['a', 2], ['c', 2]],
    'triangle-deux-wagons': [['c', 0], ['b', 0], ['a', 1]],
    'losange-rebroussements': [['v7', 1], ['v5', 2], ['v8', 3], ['v6', 0]]
  };
  for (const [mode, positions] of Object.entries(parked)) {
    const { grid } = new GridSession(gridCatalog[mode]);
    const { target } = prepareGridSolution(mode);
    const finish = grid.bare(grid.fromPlacement(target.logical, target.placement));
    assert.deepEqual(finish.groups.map(group => group.cells.map(Math.abs).toSorted((a, b) => a - b)),
      positions.map(([segment, offset], i) => grid.lines[segment].slice(offset, offset + grid.stock[i + 1].length)), mode);
  }
});

test('Trois échanges montrent une permutation exacte entre les positions de départ et d’arrivée', () => {
  for (const [mode, first, second] of [
    ['petit-evitement', 'W1', 'W2'],
    ['echange-voie-centrale', 'W1', 'W2'],
    ['triangle-rebroussement', 'W2', 'W3']
  ]) {
    const { grid, initial } = new GridSession(gridCatalog[mode]);
    const { target } = prepareGridSolution(mode);
    const finish = grid.fromPlacement(target.logical, target.placement);
    const startGroups = grid.bare(initial).groups, endGroups = grid.bare(finish).groups;
    const a = grid.stockIndex[first] - 1, b = grid.stockIndex[second] - 1;
    const cells = group => group.cells.map(Math.abs);
    assert.deepEqual(cells(endGroups[a]), cells(startGroups[b]), mode);
    assert.deepEqual(cells(endGroups[b]), cells(startGroups[a]), mode);
    for (const [index, group] of startGroups.entries()) {
      if (index !== a && index !== b) assert.deepEqual(cells(endGroups[index]), cells(group), mode);
    }
    assert.equal(endGroups[0].key, startGroups[0].key, mode);
  }
});

test('Les tiroirs décalés acceptent les véhicules sur leurs voies avant les butoirs', () => {
  const { grid, goal } = new GridSession(gridCatalog['tiroirs-decales']);
  const finish = grid.state(['b', 'c', 'd', 'a'].map((segment, i) => grid.onTrack(segment, 1, 0, [i + 1])));
  assert(goal.matches(finish));
});

test('Triangle à trois tiroirs · la voie commune demande le rouge avant le jaune', () => {
  const mode = 'triangle-trois-tiroirs', puzzle = gridCatalog[mode], { grid, goal } = new GridSession(puzzle);
  const { target } = prepareGridSolution(mode);
  const finish = grid.bare(grid.fromPlacement(target.logical, target.placement));
  const red = finish.groups.find(group => group.rank === grid.stockIndex.W2);
  const yellow = finish.groups.find(group => group.rank === grid.stockIndex.W3);
  const inverted = grid.state(finish.groups.map(group => group === red ? grid.group(red.members, yellow.cells) :
    group === yellow ? grid.group(yellow.members, red.cells) : group));
  for (const [state, solved] of [[finish, true], [inverted, false]]) {
    assert.equal(goal.matches(state), solved);
    assert.equal(goal.progress(state).at(-1), solved);
  }
});

test('Le Y coche le retour de la locomotive seulement si elle est seule au bon repère', () => {
  const { grid, goal } = new GridSession(gridCatalog['school-y']);
  const { L, X, Y } = grid.stockIndex;
  const wagons = [grid.onTrack('right', 1, 1, [X]), grid.onTrack('left', 1, 1, [Y])];
  for (const [offset, parked] of [[1, false], [2, true], [3, false]]) {
    const state = grid.state([grid.onTrack('base', 1, offset, [L]), ...wagons]);
    assert.deepEqual(goal.progress(state), [parked, true, true]);
    assert.equal(goal.matches(state), parked);
  }
  const coupled = grid.state([grid.onTrack('base', 1, 2, [L, X]), wagons[1]]);
  assert.deepEqual(goal.progress(coupled), [false, false, true]);
});

test('Les tris commencent en désordre et arrivent dans l’ordre des lettres', () => {
  for (const [id, initial] of [['tri-quatre-wagons', ['W4', 'W3', 'W2', 'W1']], ['tri-en-chicane', ['W2', 'W1', 'W3']]]) {
    const puzzle = gridCatalog[id];
    assert.deepEqual(puzzle.initial.groups[0].members.toReversed().map(member => member.vehicle), ['L', ...initial]);
    assert.deepEqual(puzzle.goal.goals[0].order, ['L', ...initial.toSorted()]);
  }
  assert.deepEqual(gridCatalog['tri-quatre-wagons'].definition.segments.map(segment => segment.id), ['entry', 'exit', 'east']);
});

test('Le contrôle de conception détecte une boucle assez courte pour rattraper son propre attelage', () => {
  const rejected = formationPuzzle({ id: 'ancienne-raquette', family: 'raquette', sizes: [5, 1, 1, 1, 1, 2], engine: 2, wagons: 2 });
  assert(hasShortTurnoutLoop(initialFormation(rejected).grid));
  for (const puzzle of Object.values(gridCatalog).filter(puzzle => puzzle.family)) {
    assert(!hasShortTurnoutLoop(initialFormation(puzzle).grid), puzzle.id);
  }
});

test('La liste de destinations inclut les déplacements locaux et les attelages possibles', () => {
  const s = new GridSession(gridCatalog['crossing-two']);
  const options = s.plan('LA').choices;
  assert(options.some(c => c.segment === 'west'));
  assert(options.some(c => c.kind === 'contact'));
  for (const c of options) {
    assert(Object.values(c.placement).every(Number.isSafeInteger));
    assert(c.legs.every(l => Number.isSafeInteger(l.relation.targetOffset)));
  }
});

test('Annuler et rétablir restaurent les positions, les attelages et le compteur après rechargement', () => {
  const puzzle = gridCatalog['crossing-two'];
  const session = new GridSession(puzzle), start = session.snapshot();
  session.commit(session.plan('LA').choices[0]);
  const moved = session.snapshot();
  const split = [...session.grid.couplings(session.current)].find(turn => turn.type === 'split');
  session.toggle(session.actionFor(split));
  const detached = session.snapshot();

  assert(session.undo());
  assert.deepEqual(session.snapshot(), moved);
  assert(session.undo());
  assert.deepEqual(session.snapshot(), start);
  const restored = new GridSession(puzzle, session.serialize());
  assert(restored.redo());
  assert.deepEqual(restored.snapshot(), moved);
  assert(restored.redo());
  assert.deepEqual(restored.snapshot(), detached);
  assert.equal(restored.redo(), false);
  assert(restored.undo());
  restored.reset();
  assert.equal(restored.redo(), false);
  assert.equal(restored.undo(), false);
  assert.deepEqual(restored.snapshot(), start);
});

test('Un ancien redémarrage ne relie pas deux tentatives dans une sauvegarde', () => {
  const puzzle = gridCatalog['crossing-one'], session = new GridSession(puzzle);
  const start = session.snapshot();
  session.commit(session.plan('LA').choices[0]);
  const previousAttempt = session.snapshot();
  session.reset();
  session.commit(session.plan('LB').choices[0]);
  const nextAttempt = session.snapshot();
  const restored = new GridSession(puzzle, { ...session.serialize(), version: 3,
    signature: session.model.signature, history: [start, previousAttempt, start] });
  assert.deepEqual(restored.snapshot(), nextAttempt);
  assert(restored.undo());
  assert.deepEqual(restored.snapshot(), start);
  assert.equal(restored.undo(), false);
  assert(restored.redo());
  assert.deepEqual(restored.snapshot(), nextAttempt);
});

test('Une sauvegarde doit correspondre au départ et à l’objectif du puzzle', () => {
  const puzzle = gridCatalog['crossing-one'];
  const session = new GridSession(puzzle);
  session.commit(session.plan('LA').choices[0]);
  const saved = session.serialize();
  const oldSave = { ...saved, version: 4, signature: session.model.signature };
  assert.equal(new GridSession(puzzle, oldSave).current.key, session.current.key);

  const shifted = { ...puzzle, placement: { ...puzzle.placement, trainA: 1 } };
  assert.throws(() => new GridSession(shifted, saved), /Sauvegarde incompatible/);
  assert.throws(() => new GridSession(shifted, oldSave), /Départ de la sauvegarde incompatible/);

  const differentGoal = { ...puzzle, goal: { type: 'onSegment', vehicle: 'LA', segment: 'east' } };
  assert.throws(() => new GridSession(differentGoal, saved), /Sauvegarde incompatible/);
});

test('Le premier repère du garage est accessible et réserve le passage principal', () => {
  const s = new GridSession(gridCatalog['crossing-two']);
  const { grid } = s, { LA, A1, A2, LB, B1, B2 } = grid.stockIndex;
  const others = [
    grid.onTrack('west', 1, 0, [A2, A1]), grid.onTrack('east', 1, 4, [-LB, -B1, -B2])
  ];
  s.current = grid.state([...others, grid.onTrack('siding', 1, 0, [-LA])]);
  s.updateProjection();
  const approach = s.plan('LA').choices.find(c => c.segment === 'lead');
  assert(approach);
  const blocked = approach.route.at(-1).state;
  assert.equal(projectGrid(grid, blocked).logical.locks.J, 'siding');
  const right = blocked.groups.find(g => g.rank === LB);
  assert([...grid.moves(blocked, right)].every(t => t.walk.every(cell => grid.cells[Math.abs(cell)].segment !== 'west')));
});

function turnoutFixture() {
  const end = (junction, port = 'end') => ({ junction, port });
  return graduationGrid(compileNetwork({
    version: 1, id: 'attelage-sur-aiguillage',
    junctions: [buffer('W'), buffer('E'), buffer('N'), turnout('J', 'main', ['west', 'branch'])],
    segments: [
      { id: 'west', from: end('W'), to: end('J', 'west'), length: 3 },
      { id: 'main', from: end('J', 'main'), to: end('E'), length: 4 },
      { id: 'branch', from: end('J', 'branch'), to: end('N'), length: 3 }
    ],
    stock: [{ id: 'L', kind: 'engine', length: 1 }, { id: 'W', kind: 'wagon', length: 2 }]
  }));
}

test('Un attelage libre pile sur le Y interdit la traversée et reste accessible pour atteler', () => {
  const grid = turnoutFixture();
  const { main, branch } = grid.lines;
  const locomotive = grid.onTrack('main', 1, 2, [1]);
  const touching = grid.state([locomotive, grid.onTrack('west', 1, 1, [2])]);
  const moves = [...grid.moves(touching, locomotive)];
  assert(moves.every(move => !move.walk.some(c => branch.includes(Math.abs(c)))));
  const contact = moves.find(move => move.moved.cells[0] === main[0]);
  assert(contact);
  const couple = [...grid.couplings(contact.state)].find(turn => turn.type === 'couple');
  assert(couple);
  assert.equal(couple.state.groups.length, 1);
  assert([...grid.couplings(couple.state)].some(turn => turn.state.key === contact.state.key));
  const clear = grid.state([locomotive, grid.onTrack('west', 1, 0, [2])]);
  assert([...grid.moves(clear, locomotive)].some(move => move.walk.some(c => branch.includes(Math.abs(c)))));
});

test('Le convoi arrêté à cheval empêche aussi une extrémité de prendre la troisième branche au nœud', () => {
  const grid = turnoutFixture();
  const { main, west, branch } = grid.lines;
  const wagon = grid.group([2], [west.at(-1), main[0]]);
  const locomotive = grid.onTrack('branch', 1, 2, [1]);
  const current = grid.state([wagon, locomotive]);
  const moves = [...grid.moves(current)];
  assert(moves.some(turn => turn.moved.cells[0] === branch[1]));
  assert(moves.every(turn => turn.moved.cells[0] !== branch[0]));
  const blocked = grid.state([wagon, grid.onTrack('branch', 1, 0, [1])]);
  const { logical, placement } = projectGrid(grid, blocked);
  assert.throws(() => grid.fromPlacement(logical, placement), /Aiguillage occupé par une extrémité/);
});
