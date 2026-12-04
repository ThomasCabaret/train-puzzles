import { t } from './i18n.js';
import { makeNetwork, edgeCell } from './engine.js';

const source = 'https://www.transum.org/software/shunting/Puzzles.asp';
const range = (edge, start, count) => Array.from({ length: count }, (_, i) => edgeCell(edge, start + i));
const part = (id, reversed = false) => ({ id, reversed });
const stock = (id, label, kind, color, length = 4) => ({ id, mark: id === 'X' ? '1' : id === 'Y' ? '2' : id, label, kind, color, length });
const teal = '#67b9ae', orange = '#e9a365', blue = '#8faee2', pink = '#dca1b5';

const passing = {
  id: 'croisement', revision: 1, number: '01', title: t('Le croisement'), subtitle: t('Deux trains. Une seule voie.'),
  description: t('Faites se croiser les deux trains. Le petit garage ne peut contenir que deux véhicules : il faudra se prêter main-forte.'),
  difficulty: 2, tags: [t('2 locomotives'), t('4 wagons')], source, sourceTitle: 'Passing Trains · Transum',
  rules: [t('Chaque train doit repartir avec ses deux wagons, sa locomotive en tête.'), t('Le garage contient au maximum une locomotive et un wagon, ou deux wagons.'), t('Vous pouvez atteler, dételer, pousser et tirer. Un wagon seul ne se déplace pas.')],
  note: t('Règles de Transum ; longueurs des grandes voies et distances de départ choisies pour le jeu. Tous les véhicules ont ici la même longueur.'),
  network: {
    nodes: [
      { id: 'O', x: 65, y: 345 },
      { id: 'A', x: 475, y: 345, switch: { stem: 'est', branches: ['ouest', 'garage'], initial: 'ouest' }, labelOffset: { x: 10, y: 60 } },
      { id: 'E', x: 1035, y: 345 }, { id: 'B', x: 390, y: 230 }
    ],
    edges: [
      { id: 'ouest', from: 'O', to: 'A', length: 28 },
      { id: 'est', from: 'A', to: 'E', length: 38 },
      { id: 'garage', from: 'A', to: 'B', length: 7, via: [{ x: 443, y: 334 }, { x: 415, y: 305 }, { x: 398, y: 269 }] }
    ],
    annotations: [
      { x: 390, y: 181, title: t('PETIT GARAGE'), text: t('2 véhicules maximum'), kind: 'capacity' },
      { x: 140, y: 400, title: t('VERS L’OUEST'), kind: 'place' },
      { x: 945, y: 400, title: t('VERS L’EST'), kind: 'place' }
    ]
  },
  stock: {
    A: stock('A', t('Locomotive A'), 'engine', teal), A2: stock('A2', t('Wagon A2'), 'wagon', teal), A1: stock('A1', t('Wagon A1'), 'wagon', teal),
    B: stock('B', t('Locomotive B'), 'engine', orange), B1: stock('B1', t('Wagon B1'), 'wagon', orange), B2: stock('B2', t('Wagon B2'), 'wagon', orange)
  },
  initial: [
    { parts: [part('A2'), part('A1'), part('A')], cells: range('ouest', 6, 12) },
    { parts: [part('B', true), part('B1', true), part('B2', true)], cells: range('est', 20, 12) }
  ],
  goals: [
    { type: 'trainOnEdge', engine: 'A', edge: 'est', engineAt: 'to', order: ['A2', 'A1', 'A'], label: t('Le train A à l’est, locomotive en tête') },
    { type: 'trainOnEdge', engine: 'B', edge: 'ouest', engineAt: 'from', order: ['B', 'B1', 'B2'], label: t('Le train B à l’ouest, locomotive en tête') }
  ]
};

const triangle = {
  id: 'triangle', revision: 2, number: '02', title: t('Le petit triangle'), subtitle: t('Un tiroir trop court pour la locomotive.'),
  description: t('Échangez les wagons bleu et rose, puis ramenez la locomotive à son départ. Attention au tiroir de gauche : un wagon y tient, mais la locomotive est trop longue.'),
  difficulty: 3, tags: [t('1 locomotive'), t('2 wagons')], source, sourceTitle: 'Primary School Puzzle · Transum',
  rules: [t('Les deux wagons doivent échanger leurs emplacements de départ.'), t('La locomotive doit retrouver son emplacement de départ.'), t('La locomotive mesure deux wagons. Le tiroir à gauche ne contient qu’un wagon ; celui de droite en contient trois, et le garage supérieur quatre.'), t('Un aiguillage ne se change que lorsqu’il est entièrement dégagé.')],
  note: t('Adaptation du second schéma de Primary School Puzzle : le tiroir gauche est trop court pour la locomotive. Transum donne cette contrainte de mémoire ; les capacités de 1, 3 et 4 wagons et le rapport locomotive/wagon de 2 sont des choix explicites de cette version.'),
  network: {
    nodes: [
      { id: 'O', x: 235, y: 410 },
      { id: 'A', x: 300, y: 410, switch: { stem: 'ouest', branches: ['base', 'gauche'], initial: 'base' }, labelOffset: { x: -25, y: 65 } },
      { id: 'B', x: 795, y: 410, switch: { stem: 'est', branches: ['base', 'droite'], initial: 'base' }, labelOffset: { x: 25, y: 65 } },
      { id: 'C', x: 548, y: 270, switch: { stem: 'garage', branches: ['gauche', 'droite'], initial: 'gauche' }, labelOffset: { x: 80, y: -25 } },
      { id: 'E', x: 990, y: 410 }, { id: 'D', x: 548, y: 50 }
    ],
    edges: [
      { id: 'ouest', from: 'O', to: 'A', length: 3 }, { id: 'base', from: 'A', to: 'B', length: 31 },
      { id: 'est', from: 'B', to: 'E', length: 11 },
      { id: 'gauche', from: 'A', to: 'C', length: 15, via: [{ x: 393, y: 402 }, { x: 469, y: 360 }, { x: 523, y: 310 }] },
      { id: 'droite', from: 'C', to: 'B', length: 15, via: [{ x: 573, y: 310 }, { x: 626, y: 360 }, { x: 702, y: 402 }] },
      { id: 'garage', from: 'C', to: 'D', length: 15 }
    ],
    annotations: [
      { x: 350, y: 80, title: t('GARAGE D'), text: t('4 wagons maximum'), kind: 'capacity' },
      { x: 220, y: 345, title: t('TIROIR COURT'), text: t('1 wagon · locomotive trop longue'), kind: 'capacity' },
      { x: 910, y: 345, title: t('TIROIR DROIT'), text: t('3 wagons maximum'), kind: 'capacity' }
    ]
  },
  stock: { L: stock('L', t('Locomotive'), 'engine', teal, 8), X: stock('X', t('Wagon bleu'), 'wagon', blue), Y: stock('Y', t('Wagon rose'), 'wagon', pink) },
  initial: [
    { parts: [part('L')], cells: range('base', 12, 8) },
    { parts: [part('X')], cells: range('gauche', 10, 4) },
    { parts: [part('Y')], cells: range('droite', 3, 4) }
  ],
  goals: [
    { type: 'position', vehicle: 'X', cells: range('droite', 3, 4), label: t('Le wagon bleu à la place du rose') },
    { type: 'position', vehicle: 'Y', cells: range('gauche', 10, 4), label: t('Le wagon rose à la place du bleu') },
    { type: 'position', vehicle: 'L', cells: range('base', 12, 8), label: t('La locomotive à son départ') }
  ]
};

const bridge = {
  id: 'pont', revision: 1, number: '02', title: t('Le pont bas'), subtitle: t('La boucle n’est pas ouverte à tous.'),
  description: t('Intervertissez les deux wagons et ramenez la locomotive à son départ. Elle seule peut passer sous le pont, au sommet de la boucle.'),
  difficulty: 3, tags: [t('Une boucle'), t('Un passage limité')], source, sourceTitle: 'Low Bridge · Transum',
  rules: [t('Les deux wagons doivent échanger leurs emplacements de départ.'), t('La locomotive doit retrouver son emplacement de départ.'), t('Seule la locomotive peut emprunter le tronçon sous le pont.'), t('Les wagons doivent toujours être poussés ou tirés par une locomotive.')],
  note: t('Topologie et restriction de Low Bridge. La longueur de la boucle et le découpage en unités sont des choix de cette adaptation. Aucun plafond de passages sous le pont n’est ajouté.'),
  network: {
    nodes: [
      { id: 'A', x: 410, y: 390, switch: { stem: 'ligne', branches: ['gauche', 'droite'], initial: 'droite' }, labelOffset: { x: -40, y: 54 } },
      { id: 'B', x: 354, y: 120 }, { id: 'C', x: 466, y: 120 }, { id: 'E', x: 1035, y: 390 }
    ],
    edges: [
      { id: 'ligne', from: 'A', to: 'E', length: 39 },
      { id: 'gauche', from: 'A', to: 'B', length: 19, via: [{ x: 322, y: 374 }, { x: 255, y: 322 }, { x: 236, y: 244 }, { x: 266, y: 167 }, { x: 310, y: 135 }] },
      { id: 'pont', from: 'B', to: 'C', length: 5, allowed: ['engine'], via: [{ x: 410, y: 110 }] },
      { id: 'droite', from: 'C', to: 'A', length: 19, via: [{ x: 510, y: 135 }, { x: 554, y: 167 }, { x: 584, y: 244 }, { x: 565, y: 322 }, { x: 498, y: 374 }] }
    ],
    annotations: [{ x: 410, y: 58, title: t('PONT BAS'), text: t('Locomotive uniquement'), kind: 'bridge' }, { x: 900, y: 450, title: t('VOIE PRINCIPALE'), kind: 'place' }]
  },
  stock: { L: stock('L', t('Locomotive'), 'engine', teal), X: stock('X', t('Wagon bleu'), 'wagon', blue), Y: stock('Y', t('Wagon rose'), 'wagon', pink) },
  initial: [
    { parts: [part('L', true)], cells: range('ligne', 9, 4) },
    { parts: [part('X')], cells: range('gauche', 9, 4) },
    { parts: [part('Y')], cells: range('droite', 8, 4) }
  ],
  goals: [
    { type: 'position', vehicle: 'X', cells: range('droite', 8, 4), label: t('Le wagon bleu à la place du rose') },
    { type: 'position', vehicle: 'Y', cells: range('gauche', 9, 4), label: t('Le wagon rose à la place du bleu') },
    { type: 'position', vehicle: 'L', cells: range('ligne', 9, 4), label: t('La locomotive à son départ') }
  ]
};

export const puzzles = [passing, bridge].map(puzzle => {
  puzzle.graph = makeNetwork(puzzle.network);
  return puzzle;
});
// Drafts are deliberately excluded from the playable catalogue until a full
// solution has been verified with the chosen capacities and exact targets.
export const puzzleDrafts = [triangle].map(puzzle => {
  puzzle.graph = makeNetwork(puzzle.network);
  return puzzle;
});
export const puzzleById = (id) => puzzles.find(p => p.id === id) || puzzles[0];
