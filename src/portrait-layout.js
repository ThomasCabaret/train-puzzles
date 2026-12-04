export function setupPortrait(media, { onChange, clearPreview, tutorial }) {
  const heading = document.querySelector('.puzzle-heading');
  const title = heading.querySelector('h1');
  const stage = document.querySelector('.board-stage');
  const panel = document.getElementById('selection-panel');
  const panelParent = panel.parentElement;
  const panelNext = panel.nextElementSibling;
  const levels = document.querySelector('.puzzle-nav').cloneNode(true);
  const options = document.createElement('div');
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

  const levelButton = button(tutorial ? 'Tutoriel' : titleText.textContent, 'portrait-control portrait-level-button');
  const optionsButton = button('⋯', 'portrait-control portrait-options-button');
  optionsButton.setAttribute('aria-label', 'Options');
  const destinationButton = button('Destinations', 'portrait-control portrait-destinations');
  const closeDestinations = button('×', 'portrait-control portrait-close-destinations');
  closeDestinations.setAttribute('aria-label', 'Fermer les destinations');
  destinationButton.setAttribute('aria-controls', panel.id);
  destinationButton.setAttribute('aria-expanded', 'false');
  title.replaceChildren(titleText, levelButton);
  heading.append(optionsButton);
  stage.append(destinationButton);
  panel.prepend(closeDestinations);

  levels.id = 'portrait-levels';
  levels.className = 'portrait-control portrait-popover';
  levels.prepend(Object.assign(document.createElement('a'), { href: './index.html', textContent: 'Tutoriel' }));
  if (tutorial) levels.firstElementChild.setAttribute('aria-current', 'page');
  options.id = 'portrait-options';
  options.className = 'portrait-control portrait-popover';
  if (!tutorial) options.append(Object.assign(document.createElement('a'), { href: './index.html', textContent: 'Voir le tutoriel' }));
  for (const [label, target] of [['Règles et sources', 'rules-button'], ['Comment jouer', 'help-button'],
    [tutorial ? 'Recommencer le tutoriel' : 'Recommencer', tutorial ? 'tutorial-restart' : 'reset']]) {
    const action = button(label, '');
    action.addEventListener('click', () => {
      setPopover(null);
      document.getElementById(target).click();
    });
    options.append(action);
  }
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
    document.body.toggleAttribute('data-portrait-game', media.matches);
    if (media.matches) stage.append(panel);
    else panelParent.insertBefore(panel, panelNext);
  }
  sync();
  media.addEventListener('change', () => { sync(); onChange(); });
  return {
    close,
    update(active, count) {
      destinationButton.hidden = tutorial || !active;
      destinationButton.textContent = count ? `Destinations · ${count}` : 'Destinations';
      if (tutorial || !active) setDestinations(media.matches && tutorial && active);
    }
  };
}
