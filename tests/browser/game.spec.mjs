import { test, expect } from '@playwright/test';
import { gridCatalog } from '../../model/grid-catalog.js';
import { puzzlePath } from '../../model/level-difficulty.js';
import { GridSession } from '../../presentation/grid-session.js';
import { prepareGridSolution } from '../../presentation/grid-solution.js';
import { drawingFor, portraitDrawing, scene, stockStyle } from '../../presentation/scene.js';
import { bodyCenter, expectBoard, press, screenPoint, vehicle } from './board.mjs';

async function openPuzzle(page, mode, isMobile) {
  await page.goto(puzzlePath(mode));
  await expectBoard(page, mode, isMobile);
}

async function pickVehicle(page, id, isMobile) {
  const stock = vehicle(page, id);
  await expect(page.locator('.game')).not.toHaveClass(/is-moving/);
  // The board stays mounted while the SVG vehicles are redrawn.
  await page.locator('#board').scrollIntoViewIfNeeded();
  const point = await screenPoint(page, await bodyCenter(stock));
  if (isMobile) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await expect(stock).toHaveAttribute('aria-pressed', 'true');
}

async function expectPosition(stock, point) {
  await expect.poll(async () => {
    const actual = await bodyCenter(stock);
    return Math.hypot(actual.x - point.x, actual.y - point.y);
  }).toBeLessThan(0.1);
}

async function drag(page, isMobile, from, to, verifyPreview) {
  const positions = Array.from({ length: 10 }, (_, index) => {
    const fraction = (index + 1) / 10;
    return { x: from.x + fraction * (to.x - from.x), y: from.y + fraction * (to.y - from.y) };
  });
  if (isMobile) {
    // CDP sends touch moves through Chromium's input pipeline.
    const session = await page.context().newCDPSession(page);
    const touch = (type, point) => session.send('Input.dispatchTouchEvent', {
      type, touchPoints: point ? [{ ...point, id: 1 }] : []
    });
    await touch('touchStart', from);
    try {
      for (const point of positions) await touch('touchMove', point);
      await verifyPreview();
    } finally {
      await touch('touchEnd');
      await session.detach();
    }
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      for (const point of positions) await page.mouse.move(point.x, point.y);
      await verifyPreview();
    } finally {
      await page.mouse.up();
    }
  }
}

test('Glisser la locomotive au-delà de l’aiguillage, annuler, rétablir et recharger', async ({ page, isMobile }) => {
  const mode = 'bridge', puzzle = gridCatalog[mode], session = new GridSession(puzzle);
  const drawing = isMobile ? portraitDrawing(puzzle) : drawingFor(puzzle);
  const choice = session.plan('L').choices.find(destination => destination.segment === 'right' && destination.repere === 4);
  expect(choice.legs).toHaveLength(2);
  const initial = scene(session.logical, session.placement, drawing).find(stock => stock.id === 'L').center;
  const target = scene(choice.logical, choice.placement, drawing).find(stock => stock.id === 'L').center;
  await openPuzzle(page, mode, isMobile);

  const stock = vehicle(page, 'L'), count = page.locator('#move-count');
  await stock.scrollIntoViewIfNeeded();
  const from = await screenPoint(page, await bodyCenter(stock));
  const to = await screenPoint(page, target);
  await drag(page, isMobile, from, to, async () => {
    await expect(page.locator('#preview-layer .ghost-hooks circle').first()).toBeVisible();
    await expect(count).toHaveText('0');
  });
  await expect(count).toHaveText('2');
  await expectPosition(stock, target);
  await expect(page.locator('#preview-layer .ghost-fill')).toHaveCount(0);

  await press(page.locator('#undo'), isMobile);
  await expect(count).toHaveText('0');
  await expectPosition(stock, initial);
  await press(page.locator('#redo'), isMobile);
  await expect(count).toHaveText('2');
  await expectPosition(stock, target);
  await page.reload();
  await expectBoard(page, mode, isMobile);
  await expect(count).toHaveText('2');
  await expectPosition(stock, target);
});

function couplingName(session, action, styles) {
  const endpointVehicle = ({ group, side }) => {
    const { members } = session.logical.groups.get(group);
    return (side === 'start' ? members[0] : members.at(-1)).vehicle;
  };
  if (action.type === 'couple') {
    const [a, b] = [action.a, action.b].map(endpoint => styles[endpointVehicle(endpoint)].mark);
    return `Atteler ${a} et ${b}`;
  }
  const { members } = session.logical.groups.get(action.group);
  return `Dételer ${styles[members[action.at - 1].vehicle].mark} et ${styles[members[action.at].vehicle].mark}`;
}

async function playThrough(page, isMobile, mode) {
  const puzzle = gridCatalog[mode], session = new GridSession(puzzle);
  const drawing = isMobile ? portraitDrawing(puzzle) : drawingFor(puzzle);
  const styles = drawing.stockStyle || stockStyle;
  const { steps } = prepareGridSolution(mode);
  const count = page.locator('#move-count'), attached = page.locator('#coupler-layer .coupler-toggle.attached');
  await openPuzzle(page, mode, isMobile);

  // The trace supplies expected destinations. Every action is performed by the UI.
  for (const [index, step] of steps.entries()) {
    await test.step(`${index + 1}. ${step.label}`, async () => {
      if (step.type === 'coupling') {
        const before = await attached.count();
        await press(page.getByRole('button', { name: couplingName(session, step.action, styles), exact: true }), isMobile);
        session.toggle(step.action);
        await expect(attached).toHaveCount(before + (step.action.type === 'couple' ? 1 : -1));
      } else {
        const destination = session.plan(step.vehicle).choices.findIndex(choice => choice.endKey === step.choice.endKey);
        expect(destination).toBeGreaterThanOrEqual(0);
        await pickVehicle(page, step.vehicle, isMobile);
        const button = page.locator(`[data-destination="${destination}"]`);
        if (isMobile) {
          await page.locator('.portrait-destinations').tap();
          await button.tap();
          await expect(button).toHaveClass(/previewing/);
        } else {
          await button.hover();
          await expect(button).toHaveClass(/previewing/);
        }
        await press(button, isMobile);
        session.commit(step.choice);
      }
      await expect(count).toHaveText(String(session.count));
    });
    if (session.solved) break;
  }
  expect(session.solved).toBe(true);
  await expect(page.locator('#victory')).toBeVisible();
  for (const stock of scene(session.logical, session.placement, drawing)) {
    await expectPosition(vehicle(page, stock.id), stock.center);
  }
}

for (const [mode, title] of [['bridge', 'Le pont bas'], ['grand-evitement', 'Le grand évitement']]) {
  test(`Résoudre « ${title} » avec les commandes du plateau`, async ({ page, isMobile }) => {
    await playThrough(page, isMobile, mode);
  });
}
