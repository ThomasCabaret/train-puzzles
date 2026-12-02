# Le moteur de manœuvre

Ce document décrit le **premier moteur à cellules utilisé par le jeu publié**. La formalisation du nouveau moteur d’état sans géométrie se trouve dans [STATE_MODEL.md](STATE_MODEL.md), avec un prototype indépendant dans `model/` ; les deux ne doivent pas être confondus.

Le moteur est une fonction JavaScript pure, indépendante du DOM, du stockage et du dessin. Une action produit un nouvel état ou un refus explicite, sans modifier l’état d’origine.

## Réseau et aiguillages

Un réseau comporte des points d’intérêt et des voies entre ces points. Un point terminal porte un butoir, un point à deux voies est une liaison, et un point à trois voies est un aiguillage. Un aiguillage définit **un tronc et deux branches** ; seule la liaison tronc–branche sélectionnée est possible. Une jonction ne connecte donc pas toutes ses sorties entre elles comme le ferait un graphe ordinaire.

Une boucle est possible par reconnexion des voies. Les sens autorisés se déduisent des aiguillages, pas simplement de la forme visuelle. Le triangle de Transum est un exemple important : le sommet relie chaque bras au garage, pas directement les deux bras entre eux.

Chaque voie a une longueur logique entière et une géométrie SVG distincte. La géométrie est lissée puis échantillonnée pour dessiner les trains, mais ne sert jamais à calculer la capacité. Les exemples utilisent quatre cellules par wagon. L’aiguillage occupe une cellule commune, à libérer avant son changement.

## Matériel et convois

Chaque véhicule a une identité, une longueur, un type (`engine` ou `wagon`) et une couleur. Les véhicules attelés sont stockés dans leur ordre physique avec un chemin contigu de cellules. Le sens de la locomotive est conservé lorsque le convoi est retourné pour concaténer deux attelages.

Un déplacement décale l’ensemble du convoi d’une cellule. Il est refusé si la locomotive n’existe pas, si l’extrémité atteint un butoir ou une voie fermée, si un véhicule est rencontré, ou si une partie du matériel occuperait un tronçon interdit. Les wagons ne bougent jamais seuls. L’attelage est explicite et demande un contact réciproque entre deux extrémités ; le dételage divise les véhicules et leurs cellules sans en changer les positions.

Un convoi peut occuper plusieurs tronçons, chevaucher un aiguillage, pousser des wagons devant la locomotive, les tirer derrière, ou circuler sur une boucle. La capacité résulte de l’occupation et des longueurs : il n’y a pas de raccourci graphique qui téléporte un wagon dans un garage.

## Actions et objectifs

Actions actuellement prises en charge :

```js
{ type: 'move', engine: 'A', direction: 1 } // un pas vers l’avant de la locomotive
{ type: 'stop' }
{ type: 'switch', node: 'A' }
{ type: 'couple', engine: 'A', end: -1 }
{ type: 'uncouple', engine: 'A', at: 1 } // couper avant le deuxième véhicule du convoi
```

Les objectifs déclaratifs actuels sont l’occupation d’emplacements exacts par un véhicule et la présence d’une rame complète sur une voie avec sa locomotive en tête. Leur structure est volontairement limitée aux premières instances. Le format général des futurs puzzles reste à discuter après retour sur la jouabilité.

## État, annulation et stockage

Les instantanés contiennent tous les convois, aiguillages et compteurs. L’interface garde un instantané par manœuvre complète ou opération, et non par image d’animation. La reprise locale vérifie la version du puzzle, la présence de tous les véhicules, les longueurs, la continuité, les collisions, les restrictions de voie et les aiguillages traversés. Une sauvegarde incompatible est remplacée par une nouvelle partie. Un refus de stockage du navigateur n’empêche pas de jouer.

Le compteur regroupe les pas d’un même appui. Les opérations d’attelage et de changement d’aiguillage ne sont pas des manœuvres de déplacement. Aucun score n’est présenté comme optimal.

## Vérification

`npm test` vérifie les quatre orientations d’attelage, les déplacements aller-retour, les wagons abandonnés, les collisions, les aiguillages fermés/occupés, le garage trop court, le pont bas, les objectifs, les sauvegardes corrompues et 6 000 actions déterministes. Les solutions enregistrées dans `tests/solutions/` sont rejouées avec les seules actions du moteur, avec contrôle des invariants après chaque pas.

`node scripts/solve.mjs pont` cherche hors navigateur une solution légale par recherche heuristique. Remplacer `pont` par l’identifiant du puzzle. Ce script de développement permet de produire des scénarios de régression ; il n’apporte pas de preuve de minimalité et ne fait pas partie du site déployé.

## Limites assumées de la première version

- Le mouvement logique est discret, au quart de wagon, et non une simulation physique continue.
- Les voies ont des aiguillages à trois ports, pas de croisements à quatre ports ou de plaques tournantes.
- Les attelages sont autorisés aux deux extrémités ; les interdictions spécifiques de certains classiques demanderaient un attribut supplémentaire.
- Les capacités sont indiquées pour les points contraints, pas automatiquement cotées sur chaque voie.
- Pas encore d’éditeur de puzzle, d’import de JSON utilisateur, d’indices ni d’affichage de solution.
