# Moteur logique exécutable

Le noyau `model/` fonctionne sans DOM, dessin ni import de `src/engine.js`. Il représente les états, produit des transitions légales et recherche des solutions. Les scénarios enregistrés ne sont jamais consultés par le solveur : ils servent seulement au rejeu de régression.

## Utilisation

```js
import { RailwayProblem } from './model/problem.js';
import { examples } from './model/examples.js';

const example = examples.find(e => e.id === 'low-bridge');
const puzzle = new RailwayProblem(example.definition, example.initial, example.goal);
const initial = puzzle.initialState();
const choices = puzzle.next(initial);        // états et actions accessibles
const after = puzzle.apply(initial, choices[0].action);
const result = puzzle.solve({ maxStates: 20000, maxMs: 30000 });
if (result.status === 'solved') {
  const checked = puzzle.replay(result.actions);
  console.assert(checked.solved);
  console.assert(checked.state.key === result.final.key);
}
```

```sh
npm test
npm run model:check
npm run logic:solve -- low-bridge
npm run logic:solve -- school-triangle
npm run logic:solve -- passing-trains
npm run logic:solve -- inglenook
```

Le script affiche les états développés et écrit une solution uniquement après son rejeu intégral. Variables d’environnement : `SEARCH_LIMIT` (états développés), `SEARCH_MS` (millisecondes), `SEARCH_WEIGHT` (poids de l’heuristique). Les limites sont contrôlées entre les développements d’états ; une génération locale peut dépasser légèrement le délai.

## Objets et responsabilités

| Module | Rôle |
| --- | --- |
| `network.js` | Graphe métrique à ports, routes et ressources des aiguillages, caractéristiques du matériel |
| `state.js` | Chaînes orientées et attelées, ordre d’occupation, frontières traversées, contraintes et objectifs |
| `zone.js` | Contraintes continues, fermeture, projection existentielle, images affines, translation d’une seule variable |
| `transitions.js` | `moves`, `couple`, `split`, `successors`, `applyLogicalAction` |
| `search.js` | Recherche du chemin, suppression des états couverts, reconstruction et rejeu |
| `problem.js` | Façade `RailwayProblem` regroupant ces opérations |

Un état contient la **forme combinatoire** de la configuration et une **zone continue de placements possibles**. Les variables de marge sont existentielles ; aucun indice de cellule ni pose graphique n’est fixé. Deux sous-zones de même forme ne sont pas automatiquement interchangeables : les contraintes qui influencent la suite restent présentes. Ce choix conserve plus d’information qu’un simple ordre de wagons et évite les faux raccourcis.

## Déplacements réels, sans discrétisation des positions

Pour avancer un convoi, le moteur ferme ses contraintes, calcule sa translation monotone possible en gardant toutes les autres variables immobiles, puis énumère les parcours raccordés. Les frontières entre segments sont classées selon qu’elles traversent un corps ou un attelage. On énumère les événements combinatoires, pas des positions successives sur une grille. Les nombres employés pour identifier les classes d’événements ne deviennent jamais des poses de jeu.

Chaque arrivée est recoupée avec les contraintes de capacité, d’ordre et de contact. Le parcours balayé est contrôlé : pas de dépassement d’un wagon immobile, pas de véhicule interdit sur un pont même s’il l’aurait déjà quitté à l’arrivée, pas de branche à branche sans dégagement du tronc. Une jonction libre est réglée automatiquement ; une route occupée réserve son mode et sa ressource jusqu’au dégagement. Le sens intrinsèque du matériel est transporté le long du parcours ; reculer ne retourne pas les véhicules.

`move` conserve le convoi concerné, le sens, les segments dirigés parcourus et la classe d’arrivée. La propriété `tail` est le rang du premier segment encore occupé **dans ce parcours** ; ce n’est pas une coordonnée sur un rail. L’action comprend l’ordre final sur les voies, permettant de distinguer les contacts.

`couple` exige deux extrémités exposées, équipées et au contact. Si le contact n’est possible que sur une sous-zone du départ, cette condition est conservée. L’image affine réunit les variables en respectant les orientations.

`split` coupe une chaîne à un attelage. Les nouvelles variables sont liées par l’égalité correspondant à l’ancien convoi rigide. Elles ne deviennent indépendantes que lorsqu’une locomotive déplace effectivement l’un des groupes.

Dans le cas de la file discutée, un wagon immobile ne se range donc pas spontanément à l’autre bout. Il faut une manœuvre motorisée. Le placement centré éventuel du dessin appartiendra au moteur graphique, pas aux règles logiques.

## Recherche et vérification

La recherche explore les successeurs, garde des liens vers les parents et remonte ce chemin lorsqu’un objectif est satisfait. Une heuristique pondérée privilégie les voies cibles et les assemblages demandés. Elle n’intervient jamais dans la légalité d’une action et ne garantit pas la solution la plus courte.

Pour une même forme canonique, une zone déjà accessible qui contient entièrement une nouvelle zone rend cette dernière inutile pour la recherche d’une solution quelconque. Les zones de chemins différents ne sont pas réunies artificiellement. Les corrélations entre véhicules sont ainsi préservées, y compris après un dételage.

Résultats possibles :

- `solved` : actions, état final et statistiques ;
- `limit` : budget de temps ou d’états atteint, sans conclusion d’impossibilité ;
- `exhausted` : aucun successeur restant dans le graphe exploré, avec les règles et bornes de parcours configurées.

Le rejeu repart du JSON initial et réapplique chaque action via les opérations du moteur. Il ne recopie aucun état final fourni par le solveur. Les tests comparent la clé finale, l’objectif et des invariants ciblés. Cela complète la recherche sans constituer une preuve formelle de toute l’implémentation.

## Exemples issus de Transum

Les adaptations sont dans `examples.js`, avec leurs hypothèses métriques explicites. Le pont bas et le triangle ont été résolus depuis leur état initial, puis rejoués. Les actions trouvées sont conservées dans `tests/logical-solutions/`. Les tests lancent aussi une recherche fraîche, sans lire ces actions.

Exécution de référence du moteur actuel (temps indicatifs sur la machine de développement) :

| Adaptation | Actions trouvées | États développés | Temps de recherche | Rejeu |
| --- | ---: | ---: | ---: | --- |
| Pont bas | 8 | 141 | 0,3 s | Objectif atteint |
| Triangle | 31 | 4 122 | 6,3 s | Objectif atteint |

La solution du pont bas porte sur les objectifs encodés : échanger les arcs des deux wagons et ramener la locomotive sur la voie principale. Elle n’exige ni dételage final ni emplacement précis. Avec les arcs choisis de longueur 5, une solution peut éviter le pont ; cela ne valide pas à lui seul un dessin aux arcs plus courts. Un test dédié vérifie séparément l’interdiction du pont pendant tout le déplacement.

Le croisement dispose maintenant d’une partie complète de régression passant par les destinations locales et les attelages du nouveau moteur. Sa métrique a été corrigée après consultation de la précision de Transum : locomotive 1, wagon 2, garage 3, grandes voies 12 et 16. `npm run crossing:check` rejoue cette stratégie. Ce test n’est pas une solution trouvée par le solveur global ; les recherches globales du croisement et de l’Inglenook restent bornées.

## Portée actuelle

- Les déplacements portent sur les chaînes attelées contenant au moins une locomotive active. La poussée de groupes détachés au seul contact est refusée explicitement par le générateur ; elle est représentable comme configuration mais son mécanisme de transition reste à ajouter.
- Les convois sont des chaînes ouvertes. Pas de plaque tournante, de gravité ni de physique de roulement.
- Une action est une translation monotone ; une manœuvre avec inversion du sens comporte plusieurs actions. Les voies peuvent former des boucles et un même segment peut être occupé par plusieurs portions d’un convoi.
- L’énumération locale est bornée par défaut à deux fois le nombre de segments ajoutés au parcours ; elle évite de répéter une même arête dirigée ajoutée. `maxLegs` permet d’ajuster la borne. Plus de huit frontières de contact impliquant le groupe mobile provoquent une erreur explicite.
- Les longueurs fixes sont entières dans une unité déclarée. Les bornes métriques acceptent des rationnels binaires de précision maximale 2^-16 pour conditionner un départ sur la pose réelle. Les calculs sont limités à 128 variables de marge.
- Une solution concerne la famille de placements de l’état initial symbolique. L’interface du croisement conditionne le départ sur sa pose effective puis reconstruit toute la réalisation avant d’animer ; voir [MOUSE_ENGINE.md](MOUSE_ENGINE.md).

Le croisement publié utilise ce noyau avec `presentation/` et `src/crossing-app.js`. Le pont bas utilise aussi cette interface dans `bridge.html`, avec un retour arrière sur les positions d’intérêt pour réaliser la solution logique. Voir [le raffinement](PRESENTATION_REFINEMENT.md).
