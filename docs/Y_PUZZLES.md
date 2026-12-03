# Les deux versions du Y

Source : [Transum, Primary School Puzzle](https://www.transum.org/software/shunting/Puzzles.asp) et [ses deux dessins](https://www.transum.org/software/shunting/Shunting3.png). L’auteur rappelle les restrictions de mémoire, sans fournir de cotes complètes. Aucun corrigé détaillé n’est donné pour cette section sur la page publique consultée.

Les deux versions sont donc séparées : la restriction du garage court ne s’applique pas au second dessin, et celle du tiroir gauche court ne s’applique pas au premier.

| Instance | Restriction retenue du dessin | Cotes choisies pour l’adaptation |
| --- | --- | --- |
| `school-y`, premier dessin | Garage supérieur limité à un wagon | Locomotive 2, wagons 1 ; garage 1 ; tiroirs latéraux 6 ; bras 3 ; base 6 |
| `school-triangle`, second dessin | Tiroir gauche trop court pour la locomotive | Locomotive 2, wagons 1 ; tiroir gauche 1, droit 3 ; garage supérieur 4 ; bras 3 ; base 6 |

Les rapports numériques et les limites finies des voies longues sont des conventions d’adaptation, pas des mesures attribuées à Transum. Elles permettent de représenter les restrictions énoncées avec un matériel et un réseau finis.

## Réseau et objectifs

Trois aiguillages relient la base, les deux bras et trois tiroirs. Le tronc de l’aiguillage du sommet est le garage supérieur. Les deux bras ne communiquent pas directement ; il faut dégager les points avant de changer de route. Un engagement partiel de la locomotive ne dégage pas un tiroir trop court.

Le noyau logique exige que les wagons échangent leurs bras et que la locomotive revienne sur la base. Le raffinement jouable exige en plus que la locomotive soit seule, centrée au repère de départ : marge 2 sur la base de longueur 6. Il ne demande pas de retrouver son orientation initiale, qui n’est pas une condition explicite de l’énoncé. Le sens intrinsèque reste suivi pendant toutes les manœuvres.

## Recherche et rejeu par les contrôles du joueur

```sh
npm run school:check
npm run school:check -- --write-scenarios
```

La recherche part du réseau logique, conditionné par les poses initiales affichées. Elle trouve 27 actions pour le premier dessin (4 195 états développés) et 33 pour le second (4 459 états). Les actions sont rejouées indépendamment. Ces résultats ne prouvent pas la minimalité des solutions.

Le retour arrière de `presentation/refined-solution.js` réalise ensuite les étapes symboliques **parmi les destinations et attelages proposés au joueur**. Une dernière destination replace la locomotive sur son repère exact. Les démonstrations jouables comportent respectivement **28 interactions / 18 destinations** et **34 interactions / 22 destinations**. Aucun tableau de positions graphiques n’est injecté dans la session.

La seconde version nécessite notamment de dételer un wagon alors que la locomotive chevauche encore une frontière. Le catalogue du Y comporte donc des positions intermédiaires dans les régions où un corps traverse une jonction. Pour un convoi attelé, trois marges intérieures sont proposées dans l’intervalle réellement accessible ; pour la locomotive seule, une position intérieure suffit ici. Ce catalogue est un raffinement explicite de ces deux problèmes, sans prétention de complétude pour tous les puzzles.

Dans l’interface, ces positions sont regroupées dans un volet dépliable. Le survol de leur bouton affiche leur fantôme. Les destinations usuelles et les contacts restent directement visibles. Chaque mouvement conserve les positions des autres convois, et les attelages restent manuels.

## Dessin et vérifications

Les branches quittent les aiguillages du bas avec un dégagement presque perpendiculaire à la base, puis s’écartent largement. Le garage et les tiroirs ont leur propre dessin ; le matériel est projeté sur les chemins dirigés du réseau, sans raccourci entre branches.

`tests/school-mouse.test.mjs` vérifie les capacités propres à chaque version, le refus du passage direct entre les bras, les routes du dessin, les poses de début et fin d’animation, les attelages sans translation et l’immobilité du matériel non sélectionné. Chaque translation des deux solutions est échantillonnée en 161 poses ; les enveloppes des corps, **contours extérieurs inclus**, doivent conserver une séparation positive. Les crochets peuvent se rejoindre au contact. Le dessin du Y réserve davantage de place aux attaches en raccourcissant les corps ; les longueurs logiques ne changent pas. L’animateur vérifie aussi chaque image effectivement affichée avec cette enveloppe extérieure et annule une manœuvre si le dessin introduit une collision.

Les pages `school.html` et `school-triangle.html` partagent le contrôleur à la souris avec le pont et le croisement. Chaque version possède sa sauvegarde, son annulation et sa démonstration ; le retour depuis une démonstration restaure la partie du joueur.
