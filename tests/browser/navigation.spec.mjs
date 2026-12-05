import { test, expect } from '@playwright/test';
import { puzzlePages, publicLinks, previewLinks } from '../../scripts/puzzle-pages.mjs';
import { expectBoard, press } from './board.mjs';

test('Terminer le tutoriel, puis parcourir tous les niveaux publics', async ({ page, isMobile }) => {
  await page.goto('./');
  await expectBoard(page, 'tutorial', isMobile);

  const progress = page.locator('#tutorial-step');
  const nextCard = page.locator('#tutorial-next');
  const total = Number((await progress.textContent()).split('/')[1]);
  expect(total).toBeGreaterThan(6);
  await press(nextCard, isMobile);
  await expect(progress).toHaveText(`2 / ${total}`);
  await press(page.locator('#tutorial-previous'), isMobile);
  await expect(progress).toHaveText(`1 / ${total}`);
  for (let card = 2; card <= total; card++) {
    await press(nextCard, isMobile);
    await expect(progress).toHaveText(`${card} / ${total}`);
  }
  await expect(page.locator('#tutorial-title')).toHaveText('Prêt à jouer');
  await expect(page.locator('#move-count')).not.toHaveText('0');
  await expect(nextCard).toBeDisabled();
  await press(page.getByRole('link', { name: 'Jouer le premier puzzle' }), isMobile);

  const next = page.locator(isMobile ? '.portrait-next-puzzle' : '.puzzle-sequence [rel="next"]');
  for (const [index, { path }] of publicLinks.entries()) {
    await expectBoard(page, puzzlePages.get(path.slice(2)).id, isMobile);
    await expect(page).toHaveURL(url => url.pathname === `/train-puzzles/${path.slice(2)}`);
    if (index < publicLinks.length - 1) await press(next, isMobile);
  }
  await expect(next).toHaveCount(0);

  if (isMobile) {
    await page.locator('.portrait-level-button').tap();
    await expect(page.locator('#portrait-levels [aria-current="page"]')).toHaveText(publicLinks.at(-1).title);
    await press(page.locator(`#portrait-levels [href="${publicLinks[0].path}"]`), isMobile);
    await expectBoard(page, puzzlePages.get(publicLinks[0].path.slice(2)).id, isMobile);
  } else {
    await press(page.locator('.puzzle-sequence [rel="prev"]'), isMobile);
    await expectBoard(page, puzzlePages.get(publicLinks.at(-2).path.slice(2)).id, isMobile);
  }

  await page.goto('./');
  await expectBoard(page, puzzlePages.get(publicLinks[0].path.slice(2)).id, isMobile);
  await page.goto('./?tutorial=1');
  await expectBoard(page, 'tutorial', isMobile);
  await press(page.getByRole('link', { name: 'Passer le tutoriel' }), isMobile);
  await expectBoard(page, puzzlePages.get(publicLinks[0].path.slice(2)).id, isMobile);
});

test('Changer de langue et ouvrir chaque niveau en essai depuis son catalogue', async ({ page, isMobile }) => {
  await page.goto('./essais/');
  await press(page.getByRole('button', { name: 'Switch to English' }), isMobile);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Preview puzzles' })).toBeVisible();
  const links = page.locator('main .puzzle-nav');
  await expect(links.getByRole('link')).toHaveCount(previewLinks.length);

  for (const { path } of previewLinks) {
    await press(links.locator(`[href="${path}"]`), isMobile);
    await expectBoard(page, puzzlePages.get(`essais/${path.slice(2)}`).id, isMobile);
    await expect(page).toHaveURL(url => url.pathname === `/train-puzzles/en/essais/${path.slice(2)}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    if (isMobile) await page.locator('.portrait-level-button').tap();
    await press(page.getByRole('link', { name: 'All preview puzzles' }), isMobile);
    await expect(page.getByRole('heading', { name: 'Preview puzzles' })).toBeVisible();
  }
  await page.goto('./');
  await expectBoard(page, 'tutorial', isMobile);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('Basculer entre le tracé portrait et paysage de Railway to Hell', async ({ page, isMobile }) => {
  await page.goto('./railway-to-hell.html');
  const railLabel = page.locator('[data-rail-label="v5"]');
  const aspect = () => page.locator('#board .rail-line').first().evaluate(path => {
    const { width, height } = path.parentElement.getBBox();
    return width / height;
  });

  async function checkLayout(portrait) {
    await expectBoard(page, 'losange-rebroussements', portrait);
    await expect(railLabel).toContainText(portrait ? 'Garage nord' : 'Garage est');
    if (portrait) await expect.poll(aspect).toBeLessThan(1);
    else await expect.poll(aspect).toBeGreaterThan(1.5);
  }

  await checkLayout(isMobile);
  await page.setViewportSize(isMobile ? { width: 844, height: 390 } : { width: 390, height: 844 });
  await checkLayout(!isMobile);
});
