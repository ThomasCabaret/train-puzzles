import { formationPuzzle } from './train-formation.js';

const approach = 'Voie d’arrivée';
const departure = 'Voie de départ';
const wye = { entry: 'Voie de retour', left: 'Bras A', right: 'Bras B', cross: 'Liaison AB', west: 'Tiroir A', east: 'Tiroir B' };
const main = { entry: approach, exit: departure, middle: 'Liaison centrale', west: 'Tiroir A', east: 'Tiroir B' };

const previews = [
  {
    id: 'tri-quatre-wagons', title: 'Le tri des quatre wagons', difficulty: 1,
    family: 'un-tiroir', sizes: [8, 6, 2], engine: 1, wagons: 4,
    initialOrder: ['W4', 'W3', 'W2', 'W1'], labels: { entry: approach, exit: departure, east: 'Tiroir' },
    objective: 'Sur la voie de départ, placez la locomotive en tête, du côté du butoir. Attelez derrière elle les wagons A, B, C et D, dans cet ordre en partant de la locomotive.'
  },
  {
    id: 'tri-en-chicane', title: 'Le tri en chicane', difficulty: 3,
    family: 'rebroussements', sizes: [5, 5, 3, 3, 4], engine: 1, wagons: 3,
    initialOrder: ['W2', 'W1', 'W3'], labels: main, saveVersion: 2,
    objective: 'Amenez le train sur la voie de départ, locomotive en tête, avec les wagons attelés dans l’ordre A, B, C.'
  },
  {
    id: 'demi-tour-deux-tiroirs', title: 'Demi-tour à deux tiroirs', difficulty: 3,
    family: 'triangle', sizes: [4, 1, 2, 3, 2, 1], engine: 1, wagons: 2, labels: wye,
    objective: 'Faites repartir le train par sa voie d’arrivée, locomotive en tête, avec les wagons A puis B.'
  }
];

export const formationLevels = Object.fromEntries(previews.map(spec => [
  spec.id, { ...formationPuzzle(spec), objective: spec.objective, difficulty: spec.difficulty, saveVersion: spec.saveVersion }
]));
