import { t, msg, languageButton } from './i18n.js';
import { tutorialPage } from './tutorial.js';

export const portraitQuery = '(max-width: 700px) and (orientation: portrait)';

export function setupPortrait(media, { onChange, clearPreview, tutorial, unit, framing, focusPoint }) {
  const heading = document.querySelector('.puzzle-heading');
  const title = heading.querySelector('h1');
  const stage = document.querySelector('.board-stage');
  const nextPuzzle = heading.querySelector('.puzzle-sequence a[rel="next"]')?.cloneNode(true);
  const wrap = stage.querySelector('.board-wrap');
  const board = wrap.querySelector('#board');
  const panel = document.getElementById('selection-panel');
  const panelParent = panel.parentElement;
  const panelNext = panel.nextElementSibling;
  const levels = document.querySelector('.puzzle-nav').cloneNode(true);
  const options = document.createElement('div');
  const preview = document.documentElement.hasAttribute('data-preview');
  const titleText = document.createElement('span');
  titleText.className = 'desktop-level-title';
  titleText.textContent = title.textContent;

  function button(label, className) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = className;
    control.textContent = label;
    return control;
  }

  const levelButton = button(tutorial ? t('Tutoriel') : titleText.textContent, 'portrait-control portrait-level-button');
  const optionsButton = button('⋯', 'portrait-control portrait-options-button');
  optionsButton.setAttribute('aria-label', t('Options'));
  const destinationButton = button(t('Destinations'), 'portrait-control portrait-destinations');
  const closeDestinations = button(t('×'), 'portrait-control portrait-close-destinations');
  const zoomButton = button(t('Agrandir'), 'portrait-control portrait-zoom');
  closeDestinations.setAttribute('aria-label', t('Fermer les destinations'));
  destinationButton.setAttribute('aria-controls', panel.id);
  destinationButton.setAttribute('aria-expanded', 'false');
  title.replaceChildren(titleText, levelButton);
  heading.append(optionsButton);
  if (nextPuzzle) {
    const label = document.createElement('span');
    label.textContent = nextPuzzle.textContent;
    nextPuzzle.replaceChildren(label);
    nextPuzzle.classList.add('portrait-control', 'portrait-next-puzzle');
    document.querySelector('.board-toolbar').append(nextPuzzle);
  }
  stage.append(zoomButton, destinationButton);
  zoomButton.hidden = tutorial;
  zoomButton.setAttribute('aria-controls', 'board');
  panel.prepend(closeDestinations);

  levels.id = 'portrait-levels';
  levels.className = 'portrait-control portrait-popover';
  levels.prepend(Object.assign(document.createElement('a'), {
    href: preview ? './index.html' : `./${tutorialPage}`,
    textContent: preview ? t('Tous les essais') : t('Tutoriel')
  }));
  if (tutorial) levels.firstElementChild.setAttribute('aria-current', 'page');
  options.id = 'portrait-options';
  options.className = 'portrait-control portrait-popover';
  if (!tutorial) options.append(Object.assign(document.createElement('a'), { href: `${preview ? '../' : './'}${tutorialPage}`, textContent: t('Voir le tutoriel') }));
  const actions = [[t('Règles et sources'), 'rules-button'], ['Comment jouer', 'help-button'], ['Signaler un bug', 'report-button']];
  if (tutorial) actions.push(['Recommencer le tutoriel', 'tutorial-restart']);
  for (const [label, target] of actions) {
    const action = button(t(label), '');
    action.addEventListener('click', () => {
      setPopover(null);
      document.getElementById(target).click();
    });
    options.append(action);
  }
  options.append(languageButton());
  heading.append(levels, options);

  const popovers = [[levels, levelButton], [options, optionsButton]];
  for (const [menu, trigger] of popovers) {
    trigger.setAttribute('aria-controls', menu.id);
    trigger.addEventListener('click', () => setPopover(menu.hidden ? menu : null));
  }
  function setPopover(active) {
    for (const [menu, trigger] of popovers) {
      menu.hidden = menu !== active;
      trigger.setAttribute('aria-expanded', String(menu === active));
    }
  }
  function setDestinations(open) {
    stage.classList.toggle('destinations-open', open);
    destinationButton.setAttribute('aria-expanded', String(open));
  }
  function close() {
    if (!media.matches || tutorial || !stage.classList.contains('destinations-open')) return false;
    setDestinations(false);
    clearPreview();
    return true;
  }
  destinationButton.hidden = true;
  closeDestinations.hidden = tutorial;
  destinationButton.addEventListener('click', event => {
    setDestinations(true);
    if (event.detail === 0) closeDestinations.focus();
  });
  closeDestinations.addEventListener('click', () => { if (close()) destinationButton.focus(); });

  let zoomed = false;
  function setZoom(scale) {
    zoomed = scale > 0;
    framing.setZoom(scale);
    zoomButton.textContent = zoomed ? t('Vue d’ensemble') : t('Agrandir');
    if (!zoomed) wrap.scrollTo(0, 0);
  }
  function reveal(point, center = false) {
    if (!media.matches || !zoomed || !point) return;
    const matrix = board.getScreenCTM();
    if (!matrix) return;
    const { x, y } = new DOMPoint(point.x, point.y).matrixTransform(matrix);
    const bounds = wrap.getBoundingClientRect();
    const dx = center ? x - (bounds.left + bounds.right) / 2 : x - Math.max(bounds.left + 37, Math.min(bounds.right - 37, x));
    const dy = center ? y - (bounds.top + bounds.bottom) / 2 : y - Math.max(bounds.top + 37, Math.min(bounds.bottom - 37, y));
    if (dx) wrap.scrollLeft += dx;
    if (dy) wrap.scrollTop += dy;
  }
  zoomButton.addEventListener('click', () => {
    if (zoomed) { setZoom(0); return; }
    const matrix = board.getScreenCTM();
    if (!matrix) return;
    const bounds = wrap.getBoundingClientRect();
    const focus = focusPoint() || new DOMPoint((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2).matrixTransform(matrix.inverse());
    const scale = Math.min(framing.maxScale, 3.8 * matrix.a, Math.max(1.5 * matrix.a, 44 / unit));
    if (scale <= matrix.a + .005) return;
    setZoom(scale);
    reveal(focus, true);
  });

  document.addEventListener('click', event => {
    if (!media.matches) return;
    if (!popovers.some(([menu, trigger]) => menu.contains(event.target) || trigger.contains(event.target))) setPopover(null);
  });
  heading.addEventListener('keydown', event => {
    const open = popovers.find(([menu]) => !menu.hidden);
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setPopover(null);
      open[1].focus();
    }
  });

  function sync() {
    setPopover(null);
    setDestinations(false);
    setZoom(0);
    document.body.toggleAttribute('data-portrait-game', media.matches);
    if (media.matches) stage.append(panel);
    else panelParent.insertBefore(panel, panelNext);
  }
  sync();
  media.addEventListener('change', () => { sync(); onChange(); });
  return {
    close,
    reveal,
    update(active, count) {
      destinationButton.hidden = tutorial || !active;
      destinationButton.textContent = count ? msg`Destinations · ${count}` : t('Destinations');
      if (tutorial || !active) setDestinations(media.matches && tutorial && active);
    }
  };
}
