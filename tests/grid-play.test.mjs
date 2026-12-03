import test from 'node:test';
import assert from 'node:assert/strict';
import { GridSession, projectGrid } from '../presentation/grid-session.js';
import { gridCatalog, exchangeGoal } from '../model/grid-catalog.js';
import { crossingFinish, crossingPuzzle } from '../model/crossings.js';
import { shortestGridRoute } from '../model/grid-search.js';
import { buildGridSolution } from '../presentation/grid-solution.js';
import { gridSolutions } from '../model/grid-solutions.js';
import { animationScene, scene, drawCrossing, stockDrawing, bridgeDrawing, schoolYDrawing, schoolTriangleDrawing } from '../presentation/scene.js';
import { validateDrawing, bodyCollisions } from '../presentation/safety.js';

const same = (a, b) => a.every(v => ['front', 'rear'].every(end => {
  const p = b.find(w => w.id === v.id)[end];
  return Math.hypot(p.x - v[end].x, p.y - v[end].y) < 1e-6;
}));

for (const [mode, puzzle] of Object.entries(gridCatalog)) {
  test(`${mode} · rejeu de la solution sur la grille et continuité du dessin`, () => {
    const s = new GridSession(puzzle);
    const drawing = puzzle.wagons ? drawCrossing(...['west', 'east', 'lead', 'siding'].map(id => s.model.segmentById[id].length)) :
      { bridge: bridgeDrawing, 'school-y': schoolYDrawing, 'school-triangle': schoolTriangleDrawing }[mode];
    assert(validateDrawing(s.model, drawing));
    for (const step of buildGridSolution(mode)) {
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
    assert.equal(s.count, gridSolutions[mode].maneuvers);
    assert(new GridSession(puzzle, s.serialize()).solved);
    s.undo();
    assert(!s.solved);
  });
}

test('Croisement d’introduction · longueurs principales minimales et solution optimale', () => {
  for (const [west, east] of [[3, 3], [3, 4], [4, 3], [4, 4], [5, 3], [3, 5]]) {
    const s = new GridSession(crossingPuzzle(1, west, east)), targets = crossingFinish(s.grid, s.puzzle);
    const found = shortestGridRoute(s.grid, s.initial, layout => targets.some(g => g.key === layout.key), { targets });
    if (west === 3 && east === 5) assert.equal(found.maneuvers, gridSolutions['crossing-one'].maneuvers);
    else assert.equal(found.status, 'exhausted');
  }
});

for (const mode of ['bridge', 'school-y', 'school-triangle']) {
  test(`${mode} · optimalité sans utiliser la trace enregistrée`, () => {
    const s = new GridSession(gridCatalog[mode]), { grid } = s;
    const result = shortestGridRoute(grid, s.initial, state => exchangeGoal(grid, s.puzzle, state));
    assert.equal(result.status, 'solved');
    assert.equal(result.maneuvers, gridSolutions[mode].maneuvers);
  });
}

test('Le convoi initial peut bouger à gauche sans faire de chaque graduation une suggestion', () => {
  const s = new GridSession(gridCatalog['crossing-two']);
  const options = s.plan('LA').choices;
  assert(options.some(c => c.segment === 'west'));
  assert(options.filter(c => c.segment === 'west').every(c => !c.suggested));
  assert(options.some(c => c.suggested && c.kind === 'contact'));
  for (const c of options) {
    assert(Object.values(c.placement).every(Number.isSafeInteger));
    assert(c.legs.every(l => Number.isSafeInteger(l.relation.targetOffset)));
  }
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
