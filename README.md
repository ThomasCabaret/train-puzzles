# Les Aiguilleurs

Un atelier de casse-têtes ferroviaires jouable dans un navigateur. Application statique en français, sans compte, sans serveur applicatif, sans dépendance de production et sans ressource externe à charger.

Le catalogue jouable propose les croisements à un, deux et trois wagons, le pont bas, les deux versions du Y et huit niveaux issus de la recherche locale. Les quatorze puzzles partagent une grille logique, les mêmes commandes à la souris et une démonstration minimale en nombre de manœuvres. Les autres énoncés sont inventoriés dans [docs/SOURCES.md](docs/SOURCES.md) et [docs/transum-inventory.json](docs/transum-inventory.json).

Le croisement à deux wagons vient de [Passing Trains, Transum](https://www.transum.org/software/shunting/Puzzles.asp). La [précision de l’auteur](https://www.transum.org/Software/SW/Starter_of_the_day/starter_January9.ASP) exige de restituer les rames et de ne pas supposer que deux wagons tiennent dans le garage. Dans notre adaptation, la locomotive mesure une unité, le wagon deux et le garage utile trois. Toute occupation de l’approche d’une unité bloque le passage principal. La variante à trois wagons utilise un garage de sept unités et une voie droite trop courte pour les deux rames.

Les [autres versions du classique](docs/CROSSING_VARIANTS.md) précisent des règles différentes et incluent une formulation à *n* wagons. L’attelage entre locomotives et la traction d’une locomotive par l’autre restent des conventions de notre adaptation. Le plateau occupe maintenant le centre de l’écran ; les corps des véhicules sont séparés et seuls leurs petits attelages se rejoignent.

## Jouer

1. Cliquer sur une locomotive ou un wagon : sa composante attelée est sélectionnée, le véhicule cliqué est mis en évidence.
2. Glisser un véhicule de son convoi et le lâcher sur un aperçu fantôme. Quand deux destinations se superposent, leurs numéros sont mis en évidence sous le plateau. Cette rangée contient toutes les positions atteignables. Sur écran tactile, toucher un numéro ouvre l’aperçu à confirmer.
3. Le convoi suit les rails, règle les aiguillages libres et change de sens si nécessaire. Les autres véhicules restent immobiles.
4. Cliquer sur un point plein entre deux véhicules pour dételer ; un point creux au contact permet de ratteler. Un wagon sans moteur doit être attelé avant de bouger.
5. Chaque marche continue dans un sens compte pour une manœuvre. Un trajet avec une marche arrière compte donc pour deux. Les attelages et les dételages sont gratuits. Les flèches sur le plateau annulent ou rétablissent la dernière action. Les raccourcis sont Ctrl/Cmd Z et Ctrl/Cmd Maj Z. La partie se sauvegarde sur cet appareil.

Sur téléphone, le plateau défile horizontalement pour conserver des véhicules lisibles.

Sous le plateau, déplier **Un petit coup de pouce…**, puis cliquer sur **Voir la solution** pour regarder la résolution animée du puzzle choisi. La démonstration repart du début et joue aussi les attelages. **Revenir à ma partie** (ou Annuler) restaure la partie d’origine ; la démonstration ne l’écrase pas. Une lecture accélérée et une transcription des étapes sont disponibles.

## Développer et vérifier

Node.js 22 ou plus récent. Aucune installation de paquet n’est nécessaire.

```sh
npm run dev
```

Ouvrir http://127.0.0.1:4173/train-puzzles/ (le sous-chemin reproduit celui de GitHub Pages).

```sh
npm run check
npm test
npm run build
```

Le dossier `dist/` contient le site complet. Pour le servir exactement comme l’artefact de déploiement : `node scripts/serve.mjs --dist`. Les références, tests et outils de recherche de solutions restent hors de `dist/`.

Le premier moteur à cellules, conservé comme archive dans `classic.html`, est décrit dans [docs/ENGINE.md](docs/ENGINE.md). Le catalogue actuel utilise les définitions de [model/grid-catalog.js](model/grid-catalog.js) et le moteur de [model/grid.js](model/grid.js).

La grille mémorise les intervalles unitaires occupés, le sens des véhicules et leur regroupement par attelage. Une extrémité arrêtée pile sur la graduation d’un aiguillage empêche de traverser le nœud par les autres branches. Deux extrémités peuvent se rejoindre au contact pour s’atteler si la route est compatible. La projection vers le dessin préserve les positions exactes aux arrêts et interpole le mouvement entre elles. Le [moteur symbolique continu](docs/LOGICAL_ENGINE.md) reste disponible pour l’analyse des instances.

```sh
npm run model:check                         # valider les cinq états initiaux
npm run logic:solve -- low-bridge           # chercher puis rejouer une solution
npm run logic:solve -- school-triangle
npm run crossing:check                      # partie complète via les destinations de l’interface
```

Le solveur explore la grille par nombre de manœuvres. Les traces publiées sont rejouées par les mêmes opérations que l’interface. Les tests contrôlent les graduations aux arrêts, la continuité de l’animation et le dégagement entre les contours des véhicules.

| Puzzle | Voie gauche / droite | Garage utile | Minimum |
| --- | ---: | ---: | ---: |
| Croisement à 1 wagon | 4 / 5 | 3 | 15 |
| Croisement à 2 wagons | 8 / 9 | 3 | 18 |
| Croisement à 3 wagons | 12 / 16 | 3 | 16 |
| Pont bas | | | 18 |
| Y · garage court | | | 20 |
| Y · tiroir gauche court | | | 23 |
| Petit évitement | | | 23 |
| Pont à trois wagons | | | 27 |
| Tiroirs décalés | | | 31 |
| Grand évitement | | | 55 |

Les démonstrations dégagent les aiguillages lorsque les voies d’arrivée le permettent. Le croisement à un wagon atteint l’objectif en 15 manœuvres, puis dégage les deux rames avec deux déplacements séparés.

Pour recalculer une trace, `node scripts/solve-grid.mjs bridge --clear` utilise le solveur JavaScript et exige une arrivée dégagée. La commande `node scripts/solve-grid.mjs crossing-one --parking` produit la solution minimale et le dégagement de fin. Pour les croisements plus volumineux, le solveur hors ligne compacte les occupations. Sa recherche par couleurs fournit une borne inférieure, puis la recherche exacte garde les identités des wagons et leur ordre final. Le navigateur rejoue la trace sans requérir cet outil.

```sh
mkdir -p artifacts
g++ -std=c++20 -O3 scripts/solve-crossings.cpp -o artifacts/solve-crossings
artifacts/solve-crossings 2 8 9 1 bfs 3 clear > artifacts/croisement-2.txt
node scripts/solve-grid.mjs crossing-two artifacts/croisement-2.txt --clear
artifacts/solve-crossings 3 12 16 1 colors 3 clear > artifacts/croisement-3.txt
node scripts/solve-grid.mjs crossing-three artifacts/croisement-3.txt --clear
```

## Campagne de génération locale

Avec Node.js et un compilateur C++20, cette commande explore une tranche de réseaux sans lancer le site.

```sh
node scripts/generate-levels.mjs --cases 2460 --units 12 --out artifacts/level-search
```

Les familles sont planaires par construction. La recherche utilise une locomotive de 1 ou 2 unités et deux ou trois wagons d’une unité, avec des attelages symétriques. Elle calcule les distances vers des objectifs de voie, puis classe les départs dégagés selon le nombre minimal de manœuvres, la taille du réseau et les voies que toutes les solutions minimales empruntent.

Chaque cas terminé est écrit dans `cases/` et repris à la relance. Augmentez `--units` et `--cases` pour poursuivre au-delà de cette tranche. `--states` borne le nombre de configurations par cas, `--goals` le nombre d’objectifs testés par réseau et `--verify` le nombre de candidats rejoués avec le moteur du jeu. Le rapport `campaign.json` contient les résultats et les traces de rejeu vérifiées.

## GitHub Pages

Dépôt : https://github.com/ThomasCabaret/train-puzzles

Adresse : https://thomascabaret.github.io/train-puzzles/

Le workflow `.github/workflows/pages.yml` vérifie le code, exécute les tests, construit le site et publie `dist/` à chaque push sur `main`.

Si Pages n’est pas encore activé :

1. Ouvrir [Settings → Pages](https://github.com/ThomasCabaret/train-puzzles/settings/pages).
2. Dans **Build and deployment**, choisir **Source : GitHub Actions**.
3. Ouvrir [Actions](https://github.com/ThomasCabaret/train-puzzles/actions), sélectionner **Test and deploy GitHub Pages**, puis **Run workflow** sur `main` si nécessaire.

Aucune clé de déploiement ni secret à configurer. Tous les chemins du site sont relatifs pour fonctionner sous `/train-puzzles/`.

## Sources et dessins

Les énoncés sont attribués à Transum dans le jeu et dans le dossier documentaire. Les dessins SVG et l’interface sont créés pour ce projet. Les originaux téléchargés pour le relevé restent dans `docs/reference/`, ignorés par Git ; ils ne sont pas publiés avec le site.

Les [états raffinés et dégagements](docs/PRESENTATION_REFINEMENT.md) expliquent les positions d’intérêt explicites, la correction de la jonction du pont et les vérifications de collision du dessin. `npm run bridge:check` recherche une solution fraîche et vérifie aussi le rejeu par les destinations du joueur.

Les [deux variantes du Y](docs/Y_PUZZLES.md) sont recherchées avec `npm run school:check`, puis réalisées par retour arrière sur les destinations des joueurs. Leurs voies écartées et les collisions des corps sont vérifiées pendant le rejeu complet.
