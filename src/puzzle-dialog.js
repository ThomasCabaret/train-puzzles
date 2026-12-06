import { t, markup, msg } from './i18n.js';
import { escape } from './html.js';
import { tutorialPreferenceKey } from './tutorial.js';

const $ = id => document.getElementById(id);

function hasSavedManoeuvre(storage) {
  const saveKey = /^les-aiguilleurs:(?:[\w-]+:(?:grid|mouse)|bridge-mouse):v\d+$/;
  const advanced = snapshot => Number.isSafeInteger(snapshot?.count) && snapshot.count > 0;
  return Object.keys(storage).some(key => {
    if (!saveKey.test(key)) return false;
    try {
      const saved = JSON.parse(storage.getItem(key));
      if (advanced(saved?.current)) return true;
      return [saved?.history, saved?.future].some(stack => Array.isArray(stack) && stack.some(advanced));
    } catch { return false; }
  });
}

export function showLevelUpdate() {
  const key = 'les-aiguilleurs:level-update:1';
  try {
    if (localStorage.getItem(key) || localStorage.getItem(tutorialPreferenceKey) !== '1' || !hasSavedManoeuvre(localStorage)) return;
  } catch { return; }
  try { if (sessionStorage.getItem(key)) return; } catch { /* Still show the message once on this page. */ }

  const dialog = $('info-dialog');
  $('dialog-content').innerHTML = markup`<h2 id="level-update-title">Des objectifs plus clairs</h2><p>Les objectifs de certains puzzles ont été clarifiés. D’autres puzzles sont encore en cours de remaniement. Ces ajustements concernent le plus souvent les dernières manœuvres.</p><label class="update-option"><input id="dismiss-level-update" type="checkbox"> Ne plus afficher ce message</label>`;
  $('dialog-done').textContent = t('Continuer à jouer');
  const dismiss = $('dismiss-level-update');
  dialog.classList.add('update-dialog');
  dialog.setAttribute('aria-labelledby', 'level-update-title');
  dialog.addEventListener('close', () => {
    dialog.classList.remove('update-dialog');
    dialog.removeAttribute('aria-labelledby');
    if (dismiss.checked) {
      try { localStorage.setItem(key, '1'); } catch { /* The current tab still remembers the dismissal. */ }
    }
  }, { once: true });
  dialog.showModal();
  try { sessionStorage.setItem(key, '1'); } catch { /* The dialog remains dismissible. */ }
}

export function openPuzzleDialog(kind, { mode, puzzle, inPortrait, hasBridge }) {
  const isSchool = mode.startsWith('school'), secondSchool = mode === 'school-triangle';
  const isTutorial = mode === 'tutorial', isBridge = mode === 'bridge';
  const lengthOf = id => puzzle.definition.segments.find(segment => segment.id === id).length;
  $('info-dialog').classList.toggle('report-dialog', kind === 'report');
  $('dialog-done').textContent = kind === 'report' ? t('Fermer') : t('C’est parti');
  if (kind === 'report') {
    const issue = new URL('https://github.com/ThomasCabaret/train-puzzles/issues/new');
    const level = document.querySelector('.desktop-level-title').textContent;
    issue.searchParams.set('body', msg`Niveau : ${level}\n\nÉtapes pour reproduire le bug :\n\nRésultat observé :\n\nRésultat attendu :\n`);
    $('dialog-content').innerHTML = markup`<h2>Signaler un bug</h2><p>Ouvrez un ticket sur GitHub et décrivez les étapes qui déclenchent le problème.</p><p><a href="${escape(issue.href)}" target="_blank" rel="noopener">Ouvrir un ticket sur GitHub</a></p>`;
    $('info-dialog').showModal();
    return;
  }
  const turnoutRule = markup`<p>Une extrémité pile sur une graduation d’aiguillage bloque la traversée. Un autre convoi peut venir au contact par une branche compatible pour s’y atteler.</p>`;
  const helpDestinations = inPortrait() ? t('Ouvrez « Destinations » et touchez un numéro pour afficher le fantôme. Touchez de nouveau le même numéro pour y aller.') :
    t('Survolez un numéro pour voir la destination. Sur écran tactile, touchez un numéro pour l’afficher, puis appuyez sur « Déplacer ici ».');
  if (puzzle.labels && kind === 'rules') {
    const bridgeRule = hasBridge ? markup`<p>Seule la locomotive est admise sous le pont.</p>` : '';
    const note = isTutorial ? t('Les cartes guident chaque manœuvre. Le premier puzzle jouable vous attend à la fin.') :
      t('Niveau issu de la recherche de circuits des Aiguilleurs. La démonstration rejoue la solution sur la grille.');
    $('dialog-content').innerHTML = markup`<h2>${escape(t(puzzle.title))}</h2><p>Chaque véhicule doit tenir entièrement sur sa voie d’arrivée. Les lettres sur les wagons accompagnent leur couleur.</p><p>Un convoi attelé peut être poussé ou tiré. À chaque aiguillage, la voie commune donne accès aux deux branches.</p>${bridgeRule}${turnoutRule}<p class="source-note">${note}</p>`;
    $('info-dialog').showModal(); return;
  }
  if (isSchool && kind === 'rules') {
    $('dialog-content').innerHTML = markup`<h2>Le Y · ${secondSchool ? t('tiroir gauche court') : t('garage court')}</h2><p>Échangez les wagons bleu et rouge entre les deux bras, puis ramenez la locomotive seule à sa position initiale sur la voie principale.</p><p>${secondSchool ? t('Le tiroir gauche contient un wagon, mais pas la locomotive. Le garage supérieur accueille ici la locomotive et les deux wagons.') : t('Le garage du haut contient un seul wagon. La locomotive est trop longue pour y entrer entièrement. Les tiroirs latéraux sont suffisamment longs pour les manœuvres.')}</p><p>Au sommet, chaque bras rejoint le garage supérieur. Les deux bras ne communiquent pas directement : un convoi doit dégager les points avant de changer de branche. Un véhicule peut s’engager partiellement sur un aiguillage, sans pour autant le libérer.</p><p>Les attelages fonctionnent aux deux bouts. Un wagon ne bouge qu’avec une locomotive attelée ; les autres véhicules restent immobiles. Les destinations intermédiaires à cheval sur un aiguillage sont des étapes explicites.</p>${turnoutRule}<p class="source-note"><a href="${puzzle.source}" target="_blank" rel="noopener">Transum, Primary School Puzzle</a> · <a href="https://www.transum.org/software/shunting/Shunting3.png" target="_blank" rel="noopener">Les deux schémas originaux</a>. L’auteur rappelle les restrictions de mémoire, sans cotes complètes. Nous ne cumulons pas les restrictions des deux dessins.</p><p class="source-note">Cotes choisies : locomotive 2, wagons 1, base 6 et bras 3 ; ${secondSchool ? t('tiroirs gauche/droit 1/3 et garage supérieur 4') : t('tiroirs latéraux 6 et garage supérieur 1')}. La solution est trouvée par recherche logique, puis réalisée avec les destinations du joueur. Les arrêts du jeu sont alignés sur les graduations.</p>`;
    $('info-dialog').showModal(); return;
  }
  if (isBridge && kind === 'rules') {
    $('dialog-content').innerHTML = markup`<h2>Le pont bas · Low Bridge</h2><p>Échangez les wagons bleu et rouge entre les deux arcs, puis ramenez la locomotive sur la voie principale. Seule la locomotive peut passer sous le pont ; les wagons ne peuvent jamais y entrer, même pendant une manœuvre.</p><p>Au raccord du bas, la voie principale continue vers l’arc gauche. L’arc droit rejoint aussi l’arc gauche : il n’existe pas de virage direct entre la principale et l’arc droit.</p><p>Les attelages sont possibles aux deux bouts. Un wagon ne se déplace qu’avec la locomotive attelée. Chaque destination déplace uniquement le convoi sélectionné. Les positions près de l’aiguillage, au milieu et près du pont sont des étapes explicites ; aucun wagon détaché ne se recale automatiquement.</p>${turnoutRule}<p class="source-note"><a href="${puzzle.source}" target="_blank" rel="noopener">Énoncé Transum</a> · <a href="https://www.transum.org/software/shunting/Shunting2.png" target="_blank" rel="noopener">Schéma original</a>. La page publique donne l’énoncé et le dessin, sans solution détaillée pour ce puzzle. La démonstration a été trouvée et rejouée par notre moteur logique.</p><p class="source-note">Cotes d’adaptation : chaque véhicule mesure 1, chaque arc 5, le pont 1, la principale 10. Elles ne sont pas cotées dans l’original. Poussée et traction également décrites par <a href="https://statmath.wu.ac.at/~boehm/topics.pdf#page=20" target="_blank" rel="noopener">Walter Böhm, p.20–21</a>.</p>`;
    $('info-dialog').showModal(); return;
  }
  $('dialog-content').innerHTML = kind === 'rules' ? markup`<h2>Le croisement · Passing Trains</h2><p>Chaque locomotive retrouve ${puzzle.wagons === 1 ? t('son wagon') : t('ses wagons, dans le même ordre,')} puis repart de l’autre côté. On peut pousser ou tirer des véhicules attelés, par l’avant ou l’arrière.</p><p>Le garage accueille une locomotive et un wagon. Deux wagons immobilisés ensemble occupent aussi l’approche et bloquent le passage principal. Un aiguillage occupé doit être dégagé avant de prendre l’autre branche.</p>${turnoutRule}<p class="source-note">Énoncé du croisement à deux wagons : <a href="${puzzle.source}" target="_blank" rel="noopener">Transum, Classic Shunting Puzzles</a> · <a href="https://www.transum.org/software/shunting/Shunting1.png" target="_blank" rel="noopener">Dessin original</a>.<br><a href="${puzzle.clarification}" target="_blank" rel="noopener">Précision de l’auteur</a> : ne pas supposer que deux wagons tiennent dans le garage ; restituer les rames à l’identique.</p><p class="source-note">Longueurs choisies pour l’adaptation : locomotive 1, wagon 2, garage ${lengthOf('siding')} ; voies de gauche et de droite ${lengthOf('west')} et ${lengthOf('east')}. Le schéma d’origine ne cote pas ces longueurs. Les véhicules ne roulent qu’avec une locomotive attelée.</p>` : markup`<h2>Tout se joue sur les rails.</h2><ol><li><strong>Sélectionnez.</strong> Cliquez sur une locomotive ou un wagon : toute sa composante attelée est entourée.</li><li><strong>Composez.</strong> Les petits points pleins entre véhicules sont leurs liaisons. Cliquez pour dételer. Au contact, un point creux permet de ratteler.</li><li><strong>Choisissez une destination.</strong> ${helpDestinations} Vous pouvez aussi faire glisser le convoi sur le plateau et le lâcher quand son fantôme indique la destination voulue.</li><li><strong>Laissez manœuvrer.</strong> Le convoi suit les rails, règle les aiguillages et recule si nécessaire. Les autres véhicules restent en place.</li></ol><p>Un wagon détaché ne peut pas se déplacer seul. Sélectionnez une locomotive, amenez-la au contact puis cliquez sur le point d’attelage. Chaque marche continue dans un sens compte pour une manœuvre. Les attelages et les dételages ne sont pas comptés. Annuler revient sur le dernier clic.</p>`;
  if (kind === 'rules') $('dialog-content').insertAdjacentHTML('beforeend', markup`<h3>Conventions de cette partie</h3><p>Notre adaptation autorise aussi l’attelage entre locomotives et le déplacement d’une rame contenant une autre locomotive. Ce sont des choix de cette version ; le texte de Transum ne les précise pas explicitement.</p><h3>D’autres versions du classique</h3><p class="source-note"><a href="https://www.carendt.com/small-layout-scrapbook/page-45-january-2006/" target="_blank" rel="noopener">Carl Arendt</a> propose un garage pour un seul véhicule et interdit l’attelage à l’avant, tout en permettant de pousser. Un <a href="https://cs.nyu.edu/~shasha/papers/thought/222book.pdf#page=75" target="_blank" rel="noopener">exercice hébergé à NYU, p.65</a> étend une variante de Sam Loyd à n wagons et à n / n−1 wagons. Ces règles ne sont pas automatiquement celles de notre partie.</p>`);
  if (kind === 'help' && inPortrait() && !isTutorial) $('dialog-content').insertAdjacentHTML('beforeend', markup`<p>Touchez « Agrandir » pour jouer de plus près. Faites glisser le fond du plateau pour changer de zone, puis touchez « Vue d’ensemble » pour retrouver tout le circuit.</p>`);
  $('info-dialog').showModal();
  if (kind === 'rules') $('dialog-content').insertAdjacentHTML('beforeend', markup`<p>Le passage direct entre la gauche et la droite reste bloqué tant que l’approche du garage est occupée. La zone et l’aiguillage sont alors signalés en orange.</p>`);
}
