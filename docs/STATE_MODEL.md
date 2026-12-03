# Modèle d’état ferroviaire — spécification v1

Le réseau et les configurations du matériel sont implémentés dans [`model/`](../model/), avec des [types de données](../model/types.d.ts), quatre [exemples](../model/examples.js), des transitions et une recherche de solutions. Le croisement publié utilise ce moteur via la [couche de présentation](MOUSE_ENGINE.md). Le pont bas garde le premier moteur à cellules.

**Décision centrale : un état symbolique décrit un ensemble de placements admissibles, et non une position particulière de chaque véhicule.** Les longueurs déterminent si cet ensemble est vide. Un placement numérique peut être extrait pour contrôler les contraintes, mais n’entre jamais dans l’identité de l’état.

**Le moteur distingue la validité d’un état de son accessibilité.** Les transitions conservent les contraintes du départ et vérifient le trajet. Le solveur explore ces transitions, puis les solutions sont rejouées depuis l’état initial. Le modèle ne prétend pas constituer un quotient minimal certifié de l’espace des manœuvres.

## 1. Réseau fixe : un graphe métrique à ports

On définit `N = (J, P, E, M, R)` :

- `J` : jonctions identifiées ;
- `P(j)` : ports de chaque jonction ;
- `E` : segments reliant deux ports, chacun avec une longueur strictement positive ;
- `M(j)` : modes autorisés de la jonction ;
- `R(j,m)` : paires de ports raccordées dans un mode, avec leurs ressources d’occupation.

Chaque port appartient à un seul segment. Un segment reçoit une orientation **de référence** `from → to`, qui sert à lire les ordres et les orientations. Cela ne le rend pas à sens unique.

Pour un aiguillage ordinaire, les trois ports sont `tronc`, `brancheA`, `brancheB` :

```text
mode A : tronc ↔ brancheA
mode B : tronc ↔ brancheB
```

Il n’existe pas de passage direct `brancheA ↔ brancheB`. Pour l’effectuer, le matériel doit entrer dans le tronc, dégager la jonction puis repartir par l’autre branche. Un demi-tour ne constitue pas un passage d’un port vers lui-même.

Les boucles proviennent de la reconnexion des segments. Elles n’ont pas besoin d’une primitive graphique « cercle ». Les modes à plusieurs paires de ports permettent aussi de décrire un croisement. Deux passages partageant le même cœur de croisement réservent la même ressource ; deux niveaux indépendants peuvent utiliser des ressources différentes.

Les jonctions sont des points de longueur nulle dans ce modèle mathématique. Elles ne consomment pas arbitrairement une case de longueur. Si un énoncé impose une zone de dégagement de longueur positive, on la représente comme un segment explicite entre deux ports.

## 2. Longueurs et restrictions

Les longueurs sont exprimées dans une unité commune, choisie pour rendre les données rationnelles entières. Exemple : locomotive de 10 m et wagon de 5 m deviennent 2 et 1, avec l’unité 5 m. **Une unité n’est pas une cellule de position : les marges restent continues.**

Une restriction de pont, de gabarit ou de véhicule interdit est attachée à un segment. Un point intérieur où la règle change découpe donc la voie en plusieurs segments logiques. La restriction s’applique dès qu’une partie du corps du véhicule occupe l’intérieur du segment.

Le prototype accepte une liste de types admis, une liste de véhicules exclus, une hauteur maximale et une masse maximale **par véhicule**. Il ne simule pas la charge totale d’un pont ni la dynamique du matériel.

## 3. Véhicules : des objets orientés avec deux extrémités

Chaque véhicule a :

- une identité stable et une longueur ;
- un type et un attribut `powered` ; une locomotive en panne peut rester de type locomotive avec `powered: false` ;
- deux extrémités intrinsèques, `front` et `rear`, pour les locomotives **et les wagons** ;
- la présence éventuelle d’un attelage sur chacune de ces extrémités.

Le sens de circulation à un instant donné n’est pas l’orientation du véhicule. Reculer ne retourne pas la locomotive. L’orientation est conservée lorsque le véhicule change de tronçon ou parcourt une boucle.

On distingue également un retournement **de la notation** et un retournement **du matériel**. Décrire le même convoi dans l’ordre inverse, en inversant le parcours et tous les indicateurs d’orientation, doit produire la même clé. Retourner seulement une locomotive ou un wagon doit produire un autre état.

## 4. Attelages et convois

Les attelages forment des composantes connexes en chaînes. Une chaîne est représentée par une liste ordonnée de véhicules orientés ; chaque paire consécutive est attachée. Deux listes différentes désignent des groupes détachés, même s’ils sont au contact.

```js
members: [
  { vehicle: 'L', forward: true },
  { vehicle: 'A', forward: false }
]
```

Dans cet exemple, l’avant de L est du côté de l’avant de A : l’attelage est `L.front ↔ A.front`. Les extrémités dépourvues d’attache ne peuvent pas participer à un tel lien.

L’identité de la chaîne ne dépend pas du nom de sa liste ni de son ordre d’enregistrement dans le fichier. Les wagons présents devant **et** derrière une locomotive, plusieurs locomotives dans la même chaîne et les véhicules en panne sont représentables.

Un groupe sans élément motorisé n’a pas acquis le droit de se déplacer simplement parce que sa configuration est admissible. Les groupes motorisés sont une information dérivée. L’autorisation effective d’une manœuvre appartient au moteur de transitions.

Le modèle distingue deux conventions : `pushing: 'coupled'` exige un attelage, tandis que `pushing: 'contact'` représente aussi les poussées de contact. Le générateur actuel implémente la première et refuse explicitement la seconde. La traction reste attelée. Dans la convention de contact, une extrémité sans attelage pourrait pousser sans servir à tirer. Le choix de convention appartient à l’identité du problème.

Les chaînes d’attelages fermées en anneau ne sont pas prises en charge dans cette version. On ne les assimile pas silencieusement à des chaînes ouvertes.

## 5. Convois à cheval sur plusieurs tronçons

Un convoi reçoit un parcours ordonné de segments orientés. Chaque frontière entre deux segments est qualifiée :

- `body` : elle traverse le corps d’un véhicule nommé ;
- `coupling` : elle se trouve exactement à l’attelage après un véhicule nommé.

```js
{
  id: 'train',
  members: [{ vehicle: 'L', forward: true }, { vehicle: 'A', forward: true }],
  path: [{ segment: 'principal', direction: 1 }, { segment: 'garage', direction: 1 }],
  cuts: [{ kind: 'coupling', after: 'L' }]
}
```

La locomotive est d’un côté de la frontière, le wagon de l’autre, et l’attelage occupe le passage. Celui-ci est verrouillé au même titre qu’un corps de véhicule qui le chevauche. Toute frontière traversée doit correspondre à un passage permis entre ports.

Cela évite de représenter les voies par des files indépendantes : les deux morceaux d’un même convoi restent contraints ensemble. Un convoi peut revenir sur le même segment après une boucle ; les occurrences sont identifiées par leur rang dans le parcours et ne peuvent pas se chevaucher.

## 6. Ordre, contacts et espaces entre groupes

Pour chaque segment partagé, l’état enregistre l’ordre de ses occupations selon `from → to`. Il ne donne pas une abscisse à chaque wagon.

Deux occupations successives sont soit séparées par une marge strictement positive (`gap`), soit en contact (`touch`). Le contact n’est pas un attelage. On peut en outre nommer des contacts entre extrémités intrinsèques, notamment à travers une jonction ; ils doivent emprunter une paire de ports admissible et ne pas rencontrer une ressource déjà occupée.

Les extrémités d’un convoi peuvent être contraintes à toucher un port, à être strictement à l’intérieur de leur segment, ou laissées libres entre ces cas. Cette information permet d’exprimer les phases de dégagement sans enregistrer une distance d’animation.

## 7. Marges symboliques : vérifier les capacités sans choisir une position

À chaque convoi `g`, le compilateur associe une variable auxiliaire `q_g` : la marge entre le début de son premier segment orienté et l’extrémité initiale du convoi. **L’état ne contient aucune valeur choisie pour `q_g`.**

Pour un convoi de longueur T entièrement sur un segment de longueur L :

```text
0 ≤ q_g
q_g + T ≤ L
```

Un wagon de longueur 1 sur une voie de longueur 3 est donc décrit par tout l’intervalle `0 ≤ q_g ≤ 2`, pas par les positions 0, 1 et 2 ni par une position centrale.

Si le parcours franchit une frontière située à la distance cumulée D, et que cette frontière traverse le véhicule k dont les longueurs cumulées sont Pk et Pk+1 :

```text
q_g + Pk < D < q_g + Pk+1
```

Si la frontière traverse l’attelage situé après k : `q_g + Pk+1 = D`.

L’ordre des groupes ajoute des contraintes entre leurs marges. Dans le même sens, ce sont des différences ; avec des conventions d’orientation opposées, des sommes peuvent être nécessaires. Stocker seulement la capacité restante totale ferait perdre ces corrélations.

Le noyau manipule donc des contraintes de la forme `±q_a ±q_b ≤ c` et leurs variantes strictes. Leur normalisation s’appuie sur le domaine des octogones et la fermeture de matrices de bornes ; voir [Antoine Miné, The Octagon Abstract Domain](https://arxiv.org/abs/cs/0703084). Les bornes d’entrée sont des rationnels binaires de précision maximale 2^-16, ce qui permet aussi de conditionner un départ sur la pose réelle de l’interface. Le témoin numérique est contrôlé à nouveau contre toutes les contraintes ; il sert uniquement au diagnostic.

Une région vide signifie que les longueurs, l’ordre, les contacts ou les frontières décrites sont incompatibles. On rejette alors l’état.

## 8. Le cas de la file à deux wagons

État initial : B est seul sur un segment de capacité 2. Sa marge peut varier de 0 à 1 sans choix de position canonique. A et la locomotive sont encore sur une voie d’accès.

Deux états d’arrivée sont représentables :

```text
arrivée de gauche : [A, B], au contact, B à l’extrémité droite
arrivée de droite : [B, A], au contact, B à l’extrémité gauche
```

Les contraintes de longueur imposent les placements finaux lorsque la voie est pleine. La locomotive peut rester sur l’accès, attelée à A à travers la frontière. B reste une composante détachée. Le modèle n’invente ni attelage ni motorisation pour B.

Le test correspondant vérifie ces deux configurations et les corrélations de marges. Il **ne prétend pas** avoir démontré une transition entre elles. Une poussée de B ne pourra figurer dans cette transition que si elle est réellement provoquée par une locomotive, selon les règles de contact du problème.

## 9. Aiguillages implicites et ressources occupées

La position d’un aiguillage libre n’est pas une décision de jeu dans les conventions retenues : elle est choisie par la manœuvre. Elle n’est donc pas mémorisée comme une variante de l’état.

Quand un convoi traverse une jonction, son parcours impose un mode compatible. Ce mode et ses ressources sont réservés tant que le convoi ne l’a pas dégagée. Deux convois, ou deux passages du même convoi, ne peuvent pas réserver la même ressource. Un contact ne peut pas traverser le corps d’un autre véhicule au cœur d’un croisement.

Les aiguillages payants, manœuvrables sous un train ou soumis à des signaux demanderaient d’autres conventions ; ce prototype les rejette plutôt que de conserver implicitement une mauvaise règle.

## 10. Objectifs sans indices de positions

Les prédicats disponibles portent sur :

- la présence entière d’un véhicule dans un segment logique ;
- son orientation dans ce segment ;
- un attelage entre deux extrémités nommées ;
- un ordre de véhicules dans un segment, indépendamment de leurs attelages ;
- une rame attelée avec une locomotive en tête ;
- une chaîne ordonnée pouvant chevaucher plusieurs tronçons ;
- une conjonction de ces conditions.

Les emplacements « wagon gauche » et « wagon droit » du pont ou du triangle sont des tronçons sémantiques. Le retour de la locomotive est son retour sur la voie indiquée, pas à une case choisie pour le dessin. Si un énoncé exige un emplacement précis A, on doit définir ce repère comme une zone ou une frontière du problème.

Une rame finale Inglenook peut être attelée à la locomotive à travers un aiguillage : elle n’a pas besoin de tenir intégralement dans un tiroir qui ne contient que la locomotive et trois wagons.

## 11. Clé canonique et limite de l’équivalence

La clé normalise :

- l’ordre d’enregistrement des convois et leurs noms accessoires ;
- le choix de parcourir une chaîne dans un sens ou dans l’autre ;
- les noms des variables de marge et leur changement de convention ;
- l’ordre des contraintes et leurs conséquences redondantes ;
- les paramètres fixes du réseau et des véhicules.

Elle conserve l’ordre sur les voies, les orientations intrinsèques, les attelages, les frontières traversées, les contacts explicites, les ressources occupées et les contraintes de dégagement. Elle ne contient pas le placement numérique extrait pour l’affichage ou le diagnostic.

Deux clés égales désignent la même description symbolique normalisée. **La réciproque n’est pas revendiquée comme une minimisation globale** : des descriptions plus ou moins détaillées des contacts ou des frontières peuvent encore représenter des ensembles égaux ou qui se recouvrent.

Surtout, un état S désigne un ensemble `Γ(S)` de placements. Le fait que cet ensemble soit non vide ne prouve pas que tous ses placements autorisent les mêmes prochaines manœuvres. Par exemple, une hypothèse de dégagement peut être nécessaire malgré un ordre identique des wagons. Cette hypothèse doit rester dans une garde ; on ne supprime pas sa contrainte de longueur.

## 12. Moteur de transitions

Les quatre premières opérations sont implémentées dans [`model/transitions.js`](../model/transitions.js) ; la cinquième reste une limite explicite :

1. **Déplacement** : une trajectoire continue du ou des groupes concernés, respectant à tout instant longueurs, collisions, routes et restrictions. Une marche arrière change la vitesse, pas les extrémités intrinsèques.
2. **Attelage** : contact d’extrémités compatibles et libres, puis réunion des deux composantes avec transformation correcte des orientations et des contraintes de marge.
3. **Dételage** : suppression d’un lien, puis partition du convoi sans translation spontanée des véhicules.
4. **Réglage d’une jonction libre** : opération interne gratuite dans ces conventions ; une ressource occupée ne change pas de passage.
5. **Poussée de contact**, si autorisée : toute translation d’un groupe non motorisé doit être justifiée par une chaîne de contacts transmettant la poussée d’une locomotive. La traction reste attachée.

Un déplacement est une translation monotone d’un convoi motorisé, éventuellement à travers plusieurs segments. La zone continue est transformée en gardant les autres convois immobiles. Les nouvelles descriptions sont créées aux événements où un corps ou un attelage franchit une jonction. Le parcours balayé est contrôlé, y compris les segments absents de l’arrivée, les ressources et les changements de mode possibles après dégagement. Les attelages imposent le contact ; les dételages dupliquent une variable avec une égalité, sans choisir deux nouvelles positions indépendantes.

Une zone d’arrivée décrit les placements atteignables depuis la zone de départ. Cela ne signifie pas que chaque placement de départ autorise chaque action. Les contraintes corrélées sont conservées au fil du chemin de recherche, sans remplacer le départ par un témoin plus commode. Le contrôleur graphique du croisement conditionne le départ sur le placement effectif et reconstruit une réalisation continue de toute la séquence locale.

La recherche conserve les parents et actions, élimine les états déjà couverts par une zone accessible plus grande de même forme, et reconstruit un chemin jusqu’à l’objectif. Elle est heuristique et bornée, sans garantie de minimalité. L’API, les vérifications et les limites sont décrites dans [LOGICAL_ENGINE.md](LOGICAL_ENGINE.md). Le planificateur local de l’interface explore seulement les mouvements du convoi sélectionné, sans changer les attelages ni les autres véhicules.

## 13. Vérification sur les sources et les cas limites

Les quatre exemples de [`model/examples.js`](../model/examples.js) sont indépendants des coordonnées et des cellules de l’ancienne interface :

| Exemple | Réseau | Matériel | Vérification réalisée |
| --- | --- | --- | --- |
| Passing Trains | 4 segments, 1 aiguillage | 2 locomotives, 4 wagons | État initial, capacité du garage, formations opposées et sens des locomotives |
| Low Bridge | 4 segments formant une boucle et une branche | 1 locomotive, 2 wagons | État initial, restriction sous le pont, objectifs par arcs et orientation |
| Primary School Puzzle, dessin droit | 6 segments, 3 aiguillages | Locomotive longue et 2 wagons | État initial, tiroir trop court et engagement partiel verrouillant une jonction |
| Primary School Puzzle, premier dessin | 6 segments, 3 aiguillages | Locomotive longue et 2 wagons | Garage supérieur d’un wagon, deux tiroirs longs, recherche et rejeu à la souris |
| Inglenook | 5 segments, 2 aiguillages | 1 locomotive, 8 wagons | Garages 5–3–3, rames pleines, cible formée à travers une jonction |

Les cotes absentes de Transum et les conventions choisies sont indiquées dans chaque exemple. **Le pont bas et le triangle ont maintenant des solutions trouvées et rejouées sur ce moteur logique.** Les cinq états initiaux restent validés séparément. Les anciennes solutions du jeu restent testées sur l’ancien moteur et ne servent pas de solutions au nouveau.

Les tests ajoutent le cas de la file à deux wagons, l’absence d’attelage à l’avant d’une locomotive, les attelages avant–avant, les détachés au contact, les passages à cheval sur un attelage, les descriptions inverses, les marges corrélées, les contacts à travers une jonction et les ressources d’un croisement.

Le calcul des marges est également confronté à une énumération rationnelle indépendante sur 100 petits systèmes à deux variables. Il s’agit d’un contrôle complémentaire, pas d’une preuve générale de l’implémentation.

## 14. Exécuter le moteur

```sh
npm run check
npm test
npm run model:check
npm run logic:solve -- low-bridge
npm run logic:solve -- school-triangle
```

`model:check` écrit `artifacts/state-model-report.json` pour les cinq états initiaux. `logic:solve` cherche une solution, la rejoue et écrit les actions dans `artifacts/logical-solutions/`. Les tests recherchent également des solutions fraîches et rejouent les scénarios de régression.

```js
import { compileNetwork } from './model/network.js';
import { compileState, evaluateGoal } from './model/state.js';
import { examples } from './model/examples.js';

const example = examples[0];
const model = compileNetwork(example.definition);
const state = compileState(model, example.initial);
console.log(state.key);                  // état symbolique normalisé
console.log(evaluateGoal(state, example.goal));
console.log(state.witness());            // diagnostic seulement, hors clé
```

Le prototype borne les longueurs d’entrée, le nombre de convois et la taille des parcours pour conserver des calculs numériques sûrs. Les longueurs fixes sont rationnelles à unité commune, les marges sont continues, les jonctions sont idéalisées et les convois sont des chaînes ouvertes. Pas de physique de roulement, de courbure minimale, de câbles, de gravité ni de plaque tournante dans cette version.

Le moteur semi-graphique relie maintenant le croisement et le pont à la souris. Voir les [positions d’intérêt et réservations de dégagement](PRESENTATION_REFINEMENT.md).

Les deux variantes du Y sont reliées à la souris avec un catalogue de positions partielles, et résolues sur le noyau logique : voir [Y_PUZZLES.md](Y_PUZZLES.md).
