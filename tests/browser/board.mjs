import { expect } from '@playwright/test';

export function press(locator, isMobile) {
  return isMobile ? locator.tap() : locator.click();
}

export async function expectBoard(page, mode, isMobile) {
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-puzzle', mode);
  await expect(page.locator('#stock-layer [data-vehicle]').first()).toBeVisible();
  if (isMobile) await expect(body).toHaveAttribute('data-portrait-game', '');
  else await expect(body).not.toHaveAttribute('data-portrait-game', '');
  if (await page.locator('#info-dialog.update-dialog[open]').isVisible()) {
    await press(page.locator('#dialog-done'), isMobile);
  }
}

export const vehicle = (page, id) => page.locator(`#stock-layer [data-vehicle="${id}"]`);

export function bodyCenter(stock) {
  return stock.locator('.stock-body').evaluate(path => {
    const { x, y } = path.getPointAtLength(path.getTotalLength() / 2);
    return { x, y };
  });
}

export function screenPoint(page, point) {
  return page.locator('#board').evaluate((board, { x, y }) => {
    const screen = new DOMPoint(x, y).matrixTransform(board.getScreenCTM());
    return { x: screen.x, y: screen.y };
  }, point);
}
