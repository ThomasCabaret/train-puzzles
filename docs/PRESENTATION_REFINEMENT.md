# États logiques, positions d’intérêt et dégagements

## Deux états distincts

Le noyau `model/` garde les voies occupées, l’ordre des véhicules, leur sens, les attelages et les contraintes de marge. Il ne contient pas de coordonnées de dessin. Une zone symbolique représente plusieurs poses possibles.

La session jouable conserve en plus une pose réelle et un catalogue de positions d’intérêt par problème. Pour le pont, `bridgeStops` propose les extrémités et le milieu des voies, les contacts et les attelages alignés sur une jonction. Le planificateur rapproche les positions nommées des bornes réellement accessibles ; il ne déplace aucun voisin pour les atteindre.

`presentation/refinement.js` expose une projection grossière, sans les gardes de réalisation, et une clé raffinée qui conserve la pose exacte. Les noms de régions facilitent l’inspection ; ils ne suffisent pas à fusionner deux poses susceptibles d’avoir des possibilités différentes. Cette projection n’est pas présentée comme un quotient minimal ou une bisimulation prouvée.

Un déplacement sur la même voie peut donc conserver la même projection grossière tout en changeant la clé raffinée. C’est une action animée, comptée, sauvegardée et annulable. Un wagon sans moteur exige toujours une locomotive attelée. Une insertion ne pousse jamais automatiquement un wagon détaché.

## Le pont : réseau corrigé et solution

Source : [Transum, Low Bridge](https://www.transum.org/software/shunting/Puzzles.asp) et [dessin original](https://www.transum.org/software/shunting/Shunting2.png). Le [recueil de Walter Böhm, p.20–21](https://statmath.wu.ac.at/~boehm/topics.pdf#page=20) décrit aussi la poussée et la traction.

Le tronc de l’aiguillage est **l’arc gauche**. Depuis la principale, on poursuit vers la gauche ; l’autre route relie les arcs droit et gauche pour continuer dans la boucle. La route directe principale–droite était une erreur de l’ancienne adaptation logique. Son scénario de huit actions a été remplacé.

Les wagons ne peuvent occuper aucune portion du segment sous le pont, même pendant le balayage d’un mouvement. Les objectifs échangent leurs arcs et ramènent la locomotive sur la principale. Les cotes 10/5/1/5 et les véhicules de longueur 1 sont choisies, non mesurées sur le dessin.

La page publique de Transum donne l’énoncé et l’image, sans solution détaillée pour ce deuxième puzzle. Nous ne prétendons donc pas avoir un corrigé éditorial confirmé par Transum. Une recherche fraîche du noyau trouve et rejoue 27 actions sur le réseau corrigé. Le scénario publié part aussi des poses initiales affichées.

`buildBridgeSolution()` cherche ensuite, par retour arrière, une réalisation des étapes symboliques **parmi les destinations et attelages accessibles au joueur**. Les poses ne sont pas injectées depuis un enregistrement : chaque étape passe par `plan()`, `commit()` ou `toggle()`. La démonstration comporte 27 interactions, dont 15 destinations ; la locomotive passe deux fois seule sous le pont. Aucune minimalité n’est revendiquée.

```sh
npm run bridge:check
npm run bridge:check -- --write-scenario
```

La seconde commande régénère le scénario symbolique de référence. Les tests contrôlent aussi sa réalisation avec le catalogue des positions d’intérêt.

## Le croisement : capacité utile et approche

Le garage utile conserve sa longueur 3 : une locomotive de longueur 1 et un wagon de longueur 2 y tiennent, deux wagons non. Une **approche de longueur 2**, distincte, relie ce garage aux points. C’est un choix explicite de raffinement du réseau, pas une nouvelle cote attribuée à Transum.

L’approche possède une réservation `reserves` sur la route de garage de l’aiguillage. Du matériel sur cette approche bloque donc le passage principal même sans chevaucher exactement le nœud. Ranger complètement une rame dans le garage libère cette réservation et laisse une vraie distance visuelle. La démonstration a été adaptée : 37 interactions, dont 21 destinations, avec les dégagements supplémentaires.

Cette modification change le réseau et invalide les anciennes sauvegardes du croisement ; elles ne sont pas interprétées silencieusement avec les nouvelles longueurs.

## Vérifications réutilisables du dessin

`presentation/safety.js` vérifie la continuité et la tangence des ports, ainsi que la longueur de chaque tracé. `presentation/rail-geometry.js` fournit l’abscisse curviligne utilisée pour les graduations de voie, la projection des véhicules et leurs repères de longueur. `bodyCollisions()` compare les enveloppes des corps SVG avec leurs contours et extrémités arrondis. Les disques d’attelage peuvent se rejoindre au contact.

Les deux solutions sont échantillonnées sur 81 poses par translation pour vérifier les collisions, les raccords d’animation et l’immobilité du matériel non sélectionné. Ce contrôle échantillonné n’est pas une preuve de tout mouvement continu possible. L’animateur vérifie aussi chaque image qu’il va effectivement afficher et annule une manœuvre en cas de collision visuelle. Ces vérifications doivent être appliquées aux prochains dessins, indépendamment de la validation des capacités logiques.

## Extension aux variantes du Y

Le même retour arrière est maintenant partagé dans `presentation/refined-solution.js`. Les [deux Y](Y_PUZZLES.md) ajoutent des destinations explicites à cheval sur un aiguillage, sans déplacer de voisin, et le retour de la locomotive à son repère exact. Les tests de leurs dessins utilisent 161 poses par translation.
