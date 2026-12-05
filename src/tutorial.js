import { t, msg } from './i18n.js';

export const tutorialPreferenceKey = 'les-aiguilleurs:tutorial-dismissed';
export const tutorialQuery = 'tutorial';
export const tutorialPage = `index.html?${tutorialQuery}=1`;

const instructions = ({ towardsWagons, towardsEngine, wagonsSide, engineSide }) => [
  [t('Approcher les wagons'), msg`Glissez la locomotive ${towardsWagons}. Relâchez-la quand son fantôme touche le wagon B.`],
  [t('Dételer A et B'), t('Cliquez sur le point plein entre les wagons. Ils restent à leur place, désormais séparés.')],
  [t('Atteler le wagon B'), t('Cliquez sur le point creux entre la locomotive et B. Ils forment maintenant un seul convoi.')],
  [t('Dégager l’aiguillage'), msg`Glissez le convoi ${towardsEngine}. Il doit passer entièrement de l’autre côté de l’aiguillage avant de rebrousser.`],
  [t('Garer B'), t('Glissez le convoi dans le garage. Le trajet règle l’aiguillage automatiquement.')],
  [t('Laisser B dans le garage'), t('Cliquez sur le point plein pour séparer B de la locomotive.')],
  [t('Ressortir du garage'), msg`Glissez la locomotive seule ${engineSide}. Le wagon B reste au fond du garage.`],
  [t('Approcher A'), msg`Glissez la locomotive vers le wagon A, resté ${wagonsSide}.`],
  [t('Atteler A'), t('Cliquez sur le point creux au contact de A pour l’atteler à la locomotive.')],
  [t('Rebrousser'), msg`Glissez la locomotive et A ${towardsEngine} pour libérer l’aiguillage.`],
  [t('Rejoindre B'), t('Glissez le convoi vers le garage et relâchez quand A vient au contact de B.')],
  [t('Atteler A et B'), t('Cliquez sur le point creux entre les wagons. La locomotive peut maintenant déplacer les deux ensemble.')],
  [t('Sortir les deux wagons'), msg`Glissez le convoi entier ${towardsEngine}. Le garage et l’aiguillage se libèrent.`],
  [t('Garer B puis A'), msg`Glissez le convoi jusqu’au butoir ${wagonsSide}. Les wagons sont maintenant dans l’ordre B, A.`],
  [t('Dételer la locomotive'), t('Cliquez sur le point entre A et la locomotive. Les deux wagons restent attelés entre eux.')],
  [t('Ramener la locomotive'), msg`Glissez la locomotive seule jusqu’au butoir ${engineSide}.`]
];

export function startTutorial(steps, view) {
  const game = document.querySelector('.game'), guide = document.querySelector('.tutorial-guide');
  const arrow = document.querySelector('.tutorial-pointer');
  const [outline, leader, tip] = arrow.children;
  const byId = id => document.getElementById(`tutorial-${id}`);
  const previous = byId('previous'), next = byId('next'), play = byId('play');
  play.addEventListener('click', () => {
    try { localStorage.setItem(tutorialPreferenceKey, '1'); } catch { /* The game is also playable without storage. */ }
  });
  const cards = portrait => {
    const directions = portrait ? { towardsWagons: t('vers le haut'), towardsEngine: t('vers le bas'), wagonsSide: t('en haut'), engineSide: t('en bas') } :
      { towardsWagons: t('vers la gauche'), towardsEngine: t('vers la droite'), wagonsSide: t('à gauche'), engineSide: t('à droite') };
    const { wagonsSide, engineSide } = directions;
    const moves = instructions(directions);
    return [
      { title: t('Lire l’objectif'), text: msg`Les wagons A et B sont attelés ${wagonsSide}. Il faut les ranger dans l’ordre B, A et ramener la locomotive ${engineSide}.`, target: '.puzzle-objective' },
      { title: t('Voir l’arrivée'), text: portrait ? t('Touchez « Voir l’objectif » pour afficher la disposition à atteindre.') :
        t('Survolez « Voir l’objectif » ou touchez ce bouton pour afficher la disposition à atteindre.'), target: '.objective-preview-button' },
      { title: t('Annuler ou rétablir'), text: t('Dans une partie, ces flèches reviennent sur la dernière action ou la rétablissent. Ici, avancez et reculez avec les boutons de cette carte.'), target: '.board-history' },
      { title: t('Sélectionner un convoi'), text: t('Il suffit de cliquer ou de toucher un véhicule pour sélectionner son convoi. Son contour devient doré.'), vehicle: 'L' },
      { title: t('Choisir dans la liste'), text: portrait ? t('Avec un convoi sélectionné, ouvrez « Destinations ». Touchez un numéro pour voir le fantôme, puis touchez le même numéro pour y aller.') :
        t('Vous pouvez aussi survoler une position numérotée, puis cliquer pour y aller. Sur écran tactile, touchez le numéro puis « Déplacer ici ».'), previewStep: steps[0], target: '#destinations .previewing' },
      ...steps.map((step, index) => ({ title: moves[index][0], text: moves[index][1], step })),
      { title: t('Prêt à jouer'), text: msg`B et A sont attelés ${wagonsSide}, et la locomotive est revenue ${engineSide}.` }
    ];
  };
  let activeCards = cards(view.inPortrait());
  let index = 0, target, moving = false, revision = 0;
  const isLast = () => index === activeCards.length - 1;

  function pointToTarget() {
    const element = target && game.querySelector(target);
    arrow.toggleAttribute('hidden', moving || !element);
    if (moving || !element) return;
    const area = game.getBoundingClientRect(), box = element.getBoundingClientRect(), note = guide.getBoundingClientRect();
    const left = Math.max(2, box.left - area.left - 4), right = Math.min(area.width - 2, box.right - area.left + 4);
    const top = box.top - area.top - 4, bottom = box.bottom - area.top + 4;
    const x = right - left > note.width / 2 ? Math.min(right - 12, Math.max(left + 12, note.left - area.left + 18)) : (left + right) / 2;
    const y = bottom;
    const fromX = Math.max(note.left - area.left + 18, Math.min(note.right - area.left - 18, x));
    const fromY = note.top - area.top, bend = (fromY + y) / 2;
    arrow.setAttribute('viewBox', `0 0 ${area.width} ${area.height}`);
    outline.setAttribute('x', left);
    outline.setAttribute('y', top);
    outline.setAttribute('width', Math.max(0, right - left));
    outline.setAttribute('height', bottom - top);
    leader.setAttribute('d', `M${fromX} ${fromY} Q${fromX} ${bend} ${x} ${y}`);
    tip.setAttribute('cx', x);
    tip.setAttribute('cy', y);
  }

  function controls() {
    previous.disabled = !index || moving;
    next.disabled = isLast() || moving;
    play.textContent = isLast() ? t('Jouer le premier puzzle') : t('Passer le tutoriel');
    play.classList.toggle('primary', isLast());
  }

  function render() {
    const card = activeCards[index];
    byId('title').textContent = card.title;
    byId('detail').textContent = card.text;
    byId('step').textContent = `${index + 1} / ${activeCards.length}`;
    target = view.present(card);
    controls();
    pointToTarget();
  }

  async function advance() {
    const { step } = activeCards[index];
    if (step) {
      const current = revision;
      moving = true;
      controls();
      pointToTarget();
      const succeeded = await view.execute(step);
      if (current !== revision) return;
      moving = false;
      if (!succeeded) { render(); return; }
    }
    index++;
    render();
  }

  next.addEventListener('click', () => { if (!moving && !isLast()) advance(); });
  previous.addEventListener('click', () => {
    if (!index || moving) return;
    if (activeCards[--index].step) view.undo();
    render();
  });
  byId('restart').addEventListener('click', () => {
    revision++;
    moving = false;
    index = 0;
    view.restart();
    render();
  });
  new ResizeObserver(pointToTarget).observe(game);
  window.addEventListener('resize', pointToTarget);
  render();
  return {
    refresh() {
      activeCards = cards(view.inPortrait());
      if (!moving) render();
    }
  };
}
