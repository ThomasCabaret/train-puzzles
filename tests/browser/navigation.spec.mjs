import { test, expect } from '@playwright/test';
import { gridCatalog } from '../../model/grid-catalog.js';
import { GridSession } from '../../presentation/grid-session.js';
import { puzzlePages, publicLinks, previewLinks } from '../../scripts/puzzle-pages.mjs';
import { tutorialPreferenceKey } from '../../src/tutorial.js';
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
  const railLabel = page.locator('[data-rail-label="v5"]');
  const aspect = () => page.locator('#board .rail-line').first().evaluate(path => {
    const { width, height } = path.parentElement.getBBox();
    return width / height;
  });

  async function checkLayout(portrait, language) {
    const english = language === 'en';
    const locomotiveSiding = english
      ? (portrait ? 'West siding' : 'North siding')
      : (portrait ? 'Garage ouest' : 'Garage nord');
    await expectBoard(page, 'losange-rebroussements', portrait);
    await expect(railLabel).toContainText(english ? 'Blue siding' : 'Garage bleu');
    await expect(page.locator('[data-rail-label="v6"]')).toContainText(english ? 'Yellow siding' : 'Garage jaune');
    await expect(page.locator('[data-rail-label="v7"]')).toContainText(locomotiveSiding);
    const objective = page.locator(portrait ? '.portrait-objective' : '.desktop-objective');
    await expect(objective).toBeVisible();
    await expect(objective).toContainText(locomotiveSiding.toLowerCase());
    if (portrait) await expect.poll(aspect).toBeLessThan(1);
    else await expect.poll(aspect).toBeGreaterThan(1.5);
  }

  const initialViewport = page.viewportSize();
  for (const [prefix, language] of [['', 'fr'], ['en/', 'en']]) {
    await page.setViewportSize(initialViewport);
    await page.goto(`./${prefix}railway-to-hell.html`);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await checkLayout(isMobile, language);
    await page.setViewportSize(isMobile ? { width: 844, height: 390 } : { width: 390, height: 844 });
    await checkLayout(!isMobile, language);
  }
});

test('Les noms des arcs du triangle à deux wagons suivent son orientation', async ({ page, isMobile }) => {
  const arcs = {
    fr: { portrait: ['Arc nord', 'Arc est', 'Arc ouest'], landscape: ['Arc est', 'Arc sud', 'Arc nord'] },
    en: { portrait: ['North arc', 'East arc', 'West arc'], landscape: ['East arc', 'South arc', 'North arc'] }
  };
  const checkArcs = async names => {
    for (const [i, id] of ['jk', 'km', 'mj'].entries()) {
      await expect(page.locator(`[data-rail-label="${id}"]`)).toContainText(names[i]);
    }
  };
  const initialViewport = page.viewportSize();
  for (const [prefix, language] of [['', 'fr'], ['en/', 'en']]) {
    await page.setViewportSize(initialViewport);
    await page.goto(`./${prefix}triangle-deux-wagons.html`);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expectBoard(page, 'triangle-deux-wagons', isMobile);
    const { portrait, landscape } = arcs[language];
    await checkArcs(isMobile ? portrait : landscape);
    await page.setViewportSize(isMobile ? { width: 844, height: 390 } : { width: 390, height: 844 });
    await checkArcs(isMobile ? landscape : portrait);
  }
});

test('Le message de mise à jour est réservé aux joueurs qui ont déjà progressé', async ({ page, context, isMobile }) => {
  const expectNoNotice = async () => {
    await expect(page.locator('#stock-layer [data-vehicle]').first()).toBeVisible();
    await expect(page.locator('#info-dialog')).toBeHidden();
  };
  await page.goto('./');
  await expectNoNotice();
  await press(page.getByRole('link', { name: 'Passer le tutoriel' }), isMobile);
  await expectNoNotice();

  const session = new GridSession(gridCatalog.bridge);
  const turn = session.grid.moves(session.initial).next().value;
  session.commit(session.choice([turn], 'L'));
  await page.evaluate(({ tutorialKey, saveKey, save }) => {
    localStorage.removeItem(tutorialKey);
    localStorage.setItem(saveKey, JSON.stringify(save));
  }, { tutorialKey: tutorialPreferenceKey, saveKey: `les-aiguilleurs:${session.puzzle.id}:grid:v1`, save: session.serialize() });
  await page.goto('./grand-evitement.html');
  await expectNoNotice();
  await page.evaluate(key => localStorage.setItem(key, '1'), tutorialPreferenceKey);
  await page.goto('./?tutorial=1');
  await expectNoNotice();

  await page.goto('./grand-evitement.html');
  const notice = page.getByRole('dialog', { name: 'Des objectifs plus clairs' });
  await expect(notice).toBeVisible();
  await expect(notice.locator('#dialog-content p')).toHaveText('Nous peaufinons les positions de départ et d’arrivée des puzzles avec de petits ajustements qui préservent le raisonnement nécessaire pour les résoudre.');
  await press(notice.getByRole('button', { name: 'Continuer à jouer' }), isMobile);
  await page.goto('./petit-evitement.html');
  await expect(notice).toBeHidden();

  const english = await context.newPage();
  await english.goto('./en/railway-to-hell.html');
  const englishNotice = english.getByRole('dialog', { name: 'Clearer goals' });
  await expect(englishNotice).toBeVisible();
  await press(englishNotice.getByRole('checkbox', { name: 'Do not show this message again' }), isMobile);
  await press(englishNotice.getByRole('button', { name: 'Continue playing' }), isMobile);
  await expect(englishNotice).toBeHidden();
  const next = await context.newPage();
  await next.goto('./petit-evitement.html');
  await expect(next.locator('#stock-layer [data-vehicle]').first()).toBeVisible();
  await expect(next.locator('#info-dialog')).toBeHidden();
});

test('Le signalement est accessible dans la zone de jeu', async ({ page, isMobile }) => {
  await page.goto('./petit-evitement.html');
  await expectBoard(page, 'petit-evitement', isMobile);
  await press(page.locator('.board-stage').getByRole('button', { name: 'Signaler un bug' }), isMobile);
  await expect(page.locator('#info-dialog').getByRole('link', { name: 'Ouvrir un ticket sur GitHub' })).toBeVisible();
});

test('Le nom d’une voie déclenche son surlignage au survol ou au toucher', async ({ page, isMobile }) => {
  await page.goto('./petit-evitement.html');
  await expectBoard(page, 'petit-evitement', isMobile);
  const label = page.locator('[data-rail-label="right"]');
  const highlight = page.locator('#route-layer path');
  await expect(highlight).toHaveCount(0);
  if (isMobile) await label.locator('tspan').tap();
  else await label.locator('tspan').hover();
  await expect(label).toHaveClass(/highlighted/);
  await expect(highlight).toHaveCount(2);
  if (!isMobile) await page.locator('.brand').hover();
  await expect(label).not.toHaveClass(/highlighted/, { timeout: 2500 });
  await expect(highlight).toHaveCount(0);
});
