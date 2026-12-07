import { gridSolutions } from './grid-solutions.js';
import { previewLevels, promotedLevels } from './preview-levels.js';

// Counts of reachable physical layouts, with zero-cost coupling changes
// factored out, measured by scripts/measure-levels.mjs.
const layoutCounts = {
  bridge: 2_250,
  'school-y': 8_082,
  'school-triangle': 4_722,
  'petit-evitement': 276,
  'pont-trois-wagons': 3_066,
  'tiroirs-decales': 488,
  'grand-evitement': 4_200,
  'tiroirs-en-chaine': 1_086,
  'triangle-rebroussement': 4_536,
  'triangle-compact': 121_632,
  'triangle-deux-wagons': 2_652
};

const score = id => gridSolutions[id].maneuvers + .5 * Math.log2(layoutCounts[id]);
const harder = (a, b) => score(a) - score(b);
const ranked = Object.keys(layoutCounts).sort(harder);
const difficultyOverrides = { 'crossing-one': 1, 'crossing-two': 2, 'crossing-three': 2, bridge: 2 };
export const levelDifficulty = Object.fromEntries(ranked.map((id, rank) => [
  id, 1 + Math.round(5 * rank / (ranked.length - 1))
]));
Object.assign(levelDifficulty, difficultyOverrides);
for (const puzzle of Object.values({ ...previewLevels, ...promotedLevels })) levelDifficulty[puzzle.id] = puzzle.difficulty;

const paths = { 'crossing-two': 'crossing', 'school-y': 'school', 'losange-rebroussements': 'railway-to-hell' };
export const puzzlePath = id => `./${paths[id] || id}.html`;
const families = [
  ['bridge', 'pont-trois-wagons'],
  ['school-y', 'school-triangle'],
  ['petit-evitement', 'grand-evitement'],
  ['triangle-rebroussement', 'triangle-compact', 'triangle-deux-wagons']
];
const otherLevels = ranked.filter(id => !families.some(family => family.includes(id)));
const ordered = [...families.map(family => family.toSorted(harder)), ...otherLevels.map(id => [id])]
  .sort(([a], [b]) => harder(a, b)).flat();
const opening = ['tri-quatre-wagons', 'crossing-one', 'crossing-two', 'bridge', 'crossing-three'];
const remaining = ordered.filter(id => !opening.includes(id)).flatMap(id =>
  id === 'tiroirs-decales' ? [id, 'echange-voie-centrale'] : [id]);
export const puzzlePaths = [...opening, 'echange-sur-un-y', ...remaining, 'losange-rebroussements'].map(puzzlePath);
