import { gridCatalog } from '../model/grid-catalog.js';
import { puzzlePath, puzzlePaths } from '../model/level-difficulty.js';
import { previewLevels } from '../model/preview-levels.js';

// Page copy for the original catalog. The newer levels carry their own title
// and objective alongside the puzzle definition.
const copy = {
  "crossing-one": {
    title: "Le croisement · 1 wagon",
    navTitle: "Croisement · 1 wagon",
    objective: "Faites repartir chaque train de l’autre côté, locomotive en tête. Le garage accueille une rame."
  },
  "crossing-two": {
    title: "Le croisement · 2 wagons",
    navTitle: "Croisement · 2 wagons",
    objective: "Faites se croiser les trains et reformez-les à l’identique. Le garage accueille une locomotive et un wagon."
  },
  "crossing-three": {
    title: "Le croisement · 3 wagons",
    navTitle: "Croisement · 3 wagons",
    objective: "Faites se croiser les trains et reformez-les à l’identique. Le garage accueille une locomotive et un wagon."
  },
  "bridge": {
    title: "Le pont bas",
    navTitle: "Le pont bas",
    objective: "Échangez les wagons entre les deux arcs et ramenez la locomotive sur la voie principale. Le passage sous le pont est réservé à la locomotive.",
    description: "Résolvez le puzzle du pont bas. Sélectionnez un convoi, choisissez sa destination fantôme et composez vos rames à la souris.",
    victoryTitle: "Les wagons ont échangé leurs places !",
    victoryText: "Le bleu et le rouge sont sur les arcs opposés. La locomotive est revenue sur la voie principale.",
    credit: "Low Bridge, Transum",
    solutionIntro: "Voir le pont se résoudre depuis le départ, avec les déplacements et les attelages. Votre partie est conservée."
  },
  "school-y": {
    title: "Le Y · garage court",
    navTitle: "Y · garage court",
    description: "Résolvez le puzzle du Y : garage court. Sélectionnez un convoi, choisissez sa destination fantôme et composez vos rames à la souris."
  },
  "school-triangle": {
    title: "Le Y · tiroir gauche court",
    navTitle: "Y · tiroir gauche court",
    description: "Résolvez le puzzle du Y : tiroir gauche court. Sélectionnez un convoi, choisissez sa destination fantôme et composez vos rames à la souris."
  },
  "petit-evitement": {
    title: "Le petit évitement",
    navTitle: "Petit évitement",
    objective: "Garez le wagon bleu dans le tiroir droit et le rouge dans le tiroir gauche. Ramenez la locomotive sur la voie du bas."
  },
  "pont-trois-wagons": {
    title: "Le pont à trois wagons",
    navTitle: "Pont · 3 wagons",
    objective: "Placez le bleu sur l’arc gauche et le rouge sur l’arc droit. Sur la voie principale, garez l’ocre du côté du butoir et la locomotive du côté de l’aiguillage. Le passage sous le pont est réservé à la locomotive."
  },
  "grand-evitement": {
    title: "Le grand évitement",
    navTitle: "Grand évitement",
    objective: "Placez le bleu sur la voie du haut et l’ocre dans le tiroir gauche. Sur la voie du bas, garez le wagon rouge à gauche de la locomotive."
  },
  "tiroirs-decales": {
    title: "Les tiroirs décalés",
    navTitle: "Tiroirs décalés",
    objective: "Dans le tiroir C, placez le bleu du côté du butoir et la locomotive du côté de l’aiguillage. Garez le rouge sur la liaison centrale et l’ocre dans le tiroir A."
  },
  "tiroirs-en-chaine": {
    title: "Les tiroirs en chaîne",
    navTitle: "Tiroirs en chaîne",
    objective: "Placez le bleu au tiroir E et le rouge sur la liaison est. Ramenez la locomotive au tiroir B et l’ocre au tiroir A."
  },
  "triangle-rebroussement": {
    title: "Le triangle à rebroussement",
    navTitle: "Triangle à rebroussement",
    objective: "Placez chaque wagon dans le tiroir de sa couleur et garez la locomotive sur l’arc du bas."
  },
  "triangle-compact": {
    title: "Le triangle compact",
    navTitle: "Triangle compact",
    objective: "Garez la locomotive au tiroir B, le bleu sur l’arc BC, le rouge au tiroir A et l’ocre au tiroir C."
  },
  "triangle-deux-wagons": {
    title: "Le triangle à deux wagons",
    navTitle: "Triangle · 2 wagons",
    objective: "Garez la locomotive au tiroir C, le bleu au tiroir B et le rouge sur l’arc AC."
  },
  "tutorial": {
    title: "Tutoriel · Intervertir deux wagons",
    description: "Apprenez à manœuvrer une locomotive et à intervertir deux wagons, étape par étape.",
    victoryTitle: "Les trains se sont croisés !",
    victoryText: "Chaque rame repart de l’autre côté avec sa locomotive en tête.",
    solutionIntro: "Voir le croisement se résoudre depuis le départ, avec tous les déplacements et attelages. Votre partie est conservée."
  },
  "crossingDefaults": {
    description: "Faites se croiser deux trains. Sélectionnez un convoi, choisissez sa destination fantôme et composez vos rames à la souris.",
    victoryTitle: "Les trains se sont croisés !",
    victoryText: "Chaque rame repart de l’autre côté avec sa locomotive en tête.",
    credit: "Passing Trains, Transum",
    solutionIntro: "Voir le croisement se résoudre depuis le départ, avec tous les déplacements et attelages. Votre partie est conservée."
  },
  "schoolDefaults": {
    objective: "Échangez les wagons entre les bras du Y et ramenez la locomotive à sa position initiale.",
    victoryTitle: "Les wagons ont échangé leurs places !",
    victoryText: "Les wagons sont sur les bras opposés. La locomotive est revenue à sa position initiale.",
    credit: "Primary School Puzzle, Transum",
    solutionIntro: "Voir cette version du Y se résoudre depuis le départ, avec les déplacements et les attelages. Votre partie est conservée."
  }
};

function pageData(id, puzzle) {
  const defaults = puzzle.wagons ? copy.crossingDefaults : id.startsWith('school-') ? copy.schoolDefaults : null;
  const page = { title: puzzle.title, objective: puzzle.objective, ...defaults, ...copy[id] };
  return { ...page, id, source: puzzle.source, tutorial: id === 'tutorial',
    formation: Boolean(page.objective && puzzle.goal.goals.some(goal => goal.type === 'formation') && !puzzle.wagons) };
}

const catalogPages = new Map(Object.entries(gridCatalog).map(([id, puzzle]) => [puzzlePath(id), pageData(id, puzzle)]));
export const puzzlePages = new Map([
  ['index.html', pageData('tutorial', gridCatalog.tutorial)],
  ...puzzlePaths.map(path => [path.slice(2), catalogPages.get(path)]),
  ...Object.entries(previewLevels).map(([id, puzzle]) => [`essais/${id}.html`, pageData(id, puzzle)])
]);

export const publicLinks = puzzlePaths.map(path => {
  const page = catalogPages.get(path);
  return { path, title: page.navTitle || page.title };
});
export const previewLinks = Object.entries(previewLevels).map(([id, { title }]) => ({ path: `./${id}.html`, title }));
