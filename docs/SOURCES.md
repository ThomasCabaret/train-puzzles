# Relevé des sources

Source identifiée par Thomas : [Classic Shunting Puzzles, Transum](https://www.transum.org/software/shunting/Puzzles.asp). Consultation et téléchargement des six images et de la page : 2 décembre 2026.

Le relevé exploitable est dans [transum-inventory.json](transum-inventory.json) : topologies, positions de départ, véhicules, restrictions, capacités connues et points indéterminés. Les images de travail sont conservées dans `docs/reference/` sur le poste, hors Git et hors déploiement. L’application utilise ses propres dessins SVG, avec un lien vers l’énoncé d’origine dans chaque fiche de règles.

## Ce que la source permet d’établir

| Famille | Élément déterminant | État |
| --- | --- | --- |
| Passing Trains | Deux locomotives, deux wagons chacune ; garage limité à une locomotive et un wagon | Adaptation jouable |
| Low Bridge | Boucle, deux wagons ; passage sous le pont réservé à la locomotive | Adaptation jouable |
| Primary School Puzzle, dessin gauche | Échange de deux wagons ; garage supérieur trop court pour la locomotive | Relevé ; instance complète non validée, non proposée au public |
| Primary School Puzzle, dessin droit | Même triangle, bout gauche trop court pour la locomotive | Prototype hors catalogue ; solvabilité de l’instance à valider |
| Inglenook Sidings | Trois garages de 5, 3 et 3 wagons ; huit wagons disponibles | Relevé, instance et longueur du tiroir à fixer |
| Timesaver | Réseau de triage, boucle et exemple de permutation de six wagons | Relevé, métrique des tronçons à préciser |

Les dix liens numérotés et le bonus de Transum sont des puzzles de tramways interactifs séparés. Ils ne constituent pas dix énoncés statiques de cette collection.

## Distinguer une règle d’une interprétation

Les schémas ne sont pas cotés. Les pixels ne donnent donc pas une longueur physique fiable. L’auteur lui-même exprime un souvenir incertain pour les capacités du problème d’école. Pour les deux adaptations jouables et le prototype du triangle, on fixe explicitement :

- une unité logique de longueur, indépendante des pixels ;
- les distances sur les voies sans contrainte explicite ;
- des emplacements exacts de départ et d’arrivée pour l’échange de wagons ;
- dans le prototype non publié du triangle, un rapport de longueur 2 entre locomotive et wagon et des tiroirs gauche/droit et garage du haut de 1, 3 et 4 wagons ; ces choix ne constituent pas encore une instance validée ;
- l’attelage aux deux extrémités, l’absence de mouvement libre des wagons et l’arrêt avant toute opération ;
- le comptage d’un appui continu comme une manœuvre. Ce score ne se compare pas directement aux minima publiés avec d’autres conventions.

Le croisement conserve les compositions et l’ordre des wagons d’origine. Pour le pont, le retour demandé à l’emplacement initial de la locomotive est plus précis que le simple retour à la voie principale indiqué par Transum. On n’ajoute pas la limite de deux passages sous le pont trouvée dans d’autres variantes. Aucune preuve d’impossibilité du triangle n’est revendiquée : la recherche bornée ne suffit pas à en produire une, et ce prototype n’est simplement pas retenu pour cette première version.

La capacité du garage comprend ses cellules après l’aiguillage, y compris le dernier emplacement au butoir. Le point d’aiguillage doit rester libre pour changer de branche. Un véhicule peut s’engager partiellement sur un tronçon trop court, mais le convoi ne peut dépasser le butoir ; une locomotive trop longue ne peut donc pas dégager l’aiguillage en s’y cachant.

## Références directes

- [Croisement](https://www.transum.org/software/shunting/Shunting1.png)
- [Pont bas](https://www.transum.org/software/shunting/Shunting2.png)
- [Deux triangles](https://www.transum.org/software/shunting/Shunting3.png)
- [Inglenook](https://www.transum.org/software/shunting/Shunting4.png)
- [Capacités du Timesaver](https://www.transum.org/software/shunting/Shunting5.png)
- [Exemple du Timesaver](https://www.transum.org/software/shunting/Shunting5Example.png)

## Suite prévue

Avant de transcrire les autres familles, valider leur métrique et l’instance exacte, puis ajouter une solution légale rejouée automatiquement. Ne pas annoncer une instance comme jouable sur la seule foi de la ressemblance du dessin.
