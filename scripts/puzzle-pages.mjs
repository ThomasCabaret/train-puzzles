import { gridCatalog } from '../model/grid-catalog.js';
import { puzzlePath, puzzlePaths } from '../model/level-difficulty.js';
import { previewLevels } from '../model/preview-levels.js';

// Page copy for the original catalog. The newer levels carry their own title
// and objective alongside the puzzle definition.
const copy = {
  "crossing-one": {
    title: "Le croisement · 1 wagon",
    navTitle: "Croisement · 1 wagon",
    objective: "Faites repartir chaque train de l’autre côté, locomotive en tête. Le garage peut abriter un wagon."
  },
  "crossing-two": {
    title: "Le croisement · 2 wagons",
    navTitle: "Croisement · 2 wagons",
    objective: "Faites se croiser les trains et reformez-les à l’identique. Le garage peut abriter un wagon."
  },
  "crossing-three": {
    title: "Le croisement · 3 wagons",
    navTitle: "Croisement · 3 wagons",
    objective: "Faites se croiser les trains et reformez-les à l’identique. Le garage peut abriter un wagon."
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
    objective: "Intervertissez les wagons rouge et bleu, puis ramenez la locomotive sur la voie de garage."
  },
  "pont-trois-wagons": {
    title: "Le pont à trois wagons",
    navTitle: "Pont · 3 wagons",
    objective: "Placez le bleu et le rouge de part et d’autre du pont, le bleu sur l’arc gauche. Rangez le jaune sur la voie principale. Seule la locomotive passe sous le pont."
  },
  "grand-evitement": {
    title: "Le grand évitement",
    navTitle: "Grand évitement",
    objective: "Placez le bleu sur la voie du haut et le rouge sur la voie du bas. Garez le jaune dans le tiroir gauche et la locomotive dans le tiroir droit."
  },
  "tiroirs-decales": {
    title: "Les tiroirs décalés",
    navTitle: "Tiroirs décalés",
    objective: "Intervertissez les wagons rouge et jaune. Ramenez le bleu dans son tiroir et la locomotive sur la voie de garage."
  },
  "tiroirs-en-chaine": {
    title: "Les tiroirs en chaîne",
    navTitle: "Tiroirs en chaîne",
    objective: "Intervertissez les wagons A et B. Ramenez le jaune dans son tiroir et la locomotive sur la voie de garage."
  },
  "triangle-rebroussement": {
    title: "Le triangle à rebroussement",
    navTitle: "Triangle à rebroussement",
    objective: "Intervertissez les wagons rouge et jaune. Ramenez la locomotive et le wagon bleu sur leurs voies de départ."
  },
  "triangle-compact": {
    title: "Le triangle compact",
    navTitle: "Triangle compact",
    objective: "Placez le bleu sur l’arc bleu, le rouge et le jaune dans leurs tiroirs, puis garez la locomotive sur la voie de garage."
  },
  "triangle-deux-wagons": {
    title: "Le triangle à deux wagons",
    navTitle: "Triangle · 2 wagons",
    objective: "Intervertissez les wagons A et B et ramenez la locomotive sur la voie de garage."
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
  const page = { title: puzzle.title, objective: puzzle.objective, portraitObjective: puzzle.portraitObjective, ...defaults, ...copy[id] };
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
