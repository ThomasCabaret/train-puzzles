const instructions = [
  ['Approcher les wagons', 'Glissez la locomotive vers la gauche. Relâchez-la quand son fantôme touche le wagon B.'],
  ['Dételer A et B', 'Cliquez sur le point plein entre les wagons. Ils restent à leur place, désormais séparés.'],
  ['Atteler le wagon B', 'Cliquez sur le point creux entre la locomotive et B. Ils forment maintenant un seul convoi.'],
  ['Dégager l’aiguillage', 'Glissez le convoi vers la droite. Il doit passer entièrement de l’autre côté de l’aiguillage avant de rebrousser.'],
  ['Garer B en haut', 'Glissez le convoi dans le garage. Le trajet règle l’aiguillage automatiquement.'],
  ['Laisser B dans le garage', 'Cliquez sur le point plein pour séparer B de la locomotive.'],
  ['Ressortir du garage', 'Glissez la locomotive seule sur la voie de droite. Le wagon B reste au fond du garage.'],
  ['Approcher A', 'Glissez la locomotive vers le wagon A, resté à gauche.'],
  ['Atteler A', 'Cliquez sur le point creux au contact de A pour l’atteler à la locomotive.'],
  ['Revenir à droite', 'Glissez la locomotive et A vers la droite pour libérer l’aiguillage.'],
  ['Rejoindre B', 'Glissez le convoi vers le garage et relâchez quand A vient au contact de B.'],
  ['Atteler A et B', 'Cliquez sur le point creux entre les wagons. La locomotive peut maintenant déplacer les deux ensemble.'],
  ['Sortir les deux wagons', 'Glissez le convoi entier vers la droite. Le garage et l’aiguillage se libèrent.'],
  ['Garer B puis A à gauche', 'Glissez le convoi jusqu’au butoir gauche. Les wagons sont maintenant dans l’ordre B, A.'],
  ['Dételer la locomotive', 'Cliquez sur le point entre A et la locomotive. Les deux wagons restent attelés entre eux.'],
  ['Ramener la locomotive', 'Glissez la locomotive seule jusqu’au butoir droit.']
];

export function startTutorial(steps, view) {
  const game = document.querySelector('.game'), guide = document.querySelector('.tutorial-guide');
  const arrow = document.querySelector('.tutorial-pointer');
  const [outline, leader, tip] = arrow.children;
  const byId = id => document.getElementById(`tutorial-${id}`);
  const previous = byId('previous'), next = byId('next'), finish = byId('finish'), replay = byId('replay'), play = byId('play');
  const cards = [
    { title: 'Lire l’objectif', text: 'Les wagons A et B sont attelés à gauche. Il faut les ranger dans l’ordre B, A et ramener la locomotive à droite.', target: '.puzzle-objective' },
    { title: 'Voir l’arrivée', text: 'Survolez « Voir l’objectif » ou touchez ce bouton pour afficher la disposition à atteindre.', target: '.objective-preview-button' },
    { title: 'Annuler ou rétablir', text: 'Dans une partie, ces flèches reviennent sur la dernière action ou la rétablissent. Ici, avancez et reculez avec les boutons de cette carte.', target: '.board-history' },
    { title: 'Sélectionner un convoi', text: 'Il suffit de cliquer ou de toucher un véhicule pour sélectionner son convoi. Son contour devient doré.', vehicle: 'L' },
    { title: 'Choisir dans la liste', text: 'Vous pouvez aussi survoler une position numérotée, puis cliquer pour y aller. Sur téléphone, touchez le numéro puis « Déplacer ici ».', previewStep: steps[0], target: '#destinations .previewing' },
    ...steps.map((step, index) => ({ title: instructions[index][0], text: instructions[index][1], step })),
    { title: 'Prêt à jouer', text: 'B et A sont attelés à gauche, et la locomotive est revenue à droite.' }
  ];
  let index = 0, target, moving = false, playing = false;
  const isLast = () => index === cards.length - 1;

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
    previous.disabled = !index || moving || playing;
    next.disabled = finish.disabled = isLast() || moving || playing;
    replay.disabled = moving || playing;
    play.hidden = !isLast();
  }

  function render() {
    const card = cards[index];
    byId('title').textContent = card.title;
    byId('detail').textContent = card.text;
    byId('step').textContent = `${index + 1} / ${cards.length}`;
    target = view.present(card);
    controls();
    pointToTarget();
  }

  async function advance() {
    const { step } = cards[index];
    if (step) {
      moving = true;
      controls();
      pointToTarget();
      const succeeded = await view.execute(step);
      moving = false;
      if (!succeeded) { render(); return false; }
    }
    index++;
    render();
    return true;
  }

  async function autoplay(restart) {
    playing = true;
    if (restart) { view.restart(); index = 0; render(); }
    controls();
    while (!isLast()) {
      await new Promise(resolve => setTimeout(resolve, 750));
      if (!await advance()) break;
    }
    playing = false;
    controls();
  }

  next.addEventListener('click', () => { if (!moving && !playing && !isLast()) advance(); });
  previous.addEventListener('click', () => {
    if (!index || moving || playing) return;
    if (cards[--index].step) view.undo();
    render();
  });
  finish.addEventListener('click', () => autoplay(false));
  replay.addEventListener('click', () => autoplay(true));
  new ResizeObserver(pointToTarget).observe(game);
  window.addEventListener('resize', pointToTarget);
  render();
}
