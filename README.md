# Les Aiguilleurs

Un atelier de casse-têtes ferroviaires jouable dans un navigateur, en français et en anglais. Le site statique fonctionne sans compte, sans serveur applicatif et sans ressource externe à charger.

Le tutoriel mène à un catalogue de 18 puzzles publics qui s’ouvre sur le tri des quatre wagons et se termine par Railway to Hell. Les puzzles utilisent une grille logique, des commandes à la souris et au toucher et une démonstration animée. Treize niveaux supplémentaires se trouvent dans le [catalogue des essais](https://thomascabaret.github.io/train-puzzles/essais/). Les énoncés d’origine sont inventoriés dans [docs/SOURCES.md](docs/SOURCES.md) et [docs/transum-inventory.json](docs/transum-inventory.json).

Le croisement à deux wagons vient de [Passing Trains, Transum](https://www.transum.org/software/shunting/Puzzles.asp). La [précision de l’auteur](https://www.transum.org/Software/SW/Starter_of_the_day/starter_January9.ASP) exige de restituer les rames et de ne pas supposer que deux wagons tiennent dans le garage. Dans nos trois variantes, la locomotive mesure une unité et le wagon deux. Le garage utile fait deux unités et peut abriter un wagon entier. Toute occupation de l’approche d’une unité bloque le passage principal.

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

Node.js 22 ou plus récent. Installez les outils de construction et de test avec `npm ci`.

```sh
npm run dev
```

Ouvrir http://127.0.0.1:4173/train-puzzles/ (le sous-chemin reproduit celui de GitHub Pages).

```sh
npm run check
npm test
npm run build
```

Le build régénère `dist/` à partir du gabarit [templates/puzzle.html](templates/puzzle.html), du [catalogue](model/grid-catalog.js) et des [textes des pages](scripts/puzzle-pages.mjs). La commande `node scripts/serve.mjs` sert cet artefact en local. Les références, tests et outils de recherche de solutions restent hors de `dist/`.

Les tests navigateur lancent Chromium en bureau et en portrait tactile émulé. Ils construisent le site et démarrent un serveur de test sur le port 4174. En cas d’échec, la trace Playwright est conservée dans `artifacts/browser-tests/`.

```sh
npx playwright install --only-shell chromium
npm run test:browser
```

Le premier moteur à cellules, conservé comme archive dans `classic.html`, est décrit dans [docs/ENGINE.md](docs/ENGINE.md). Le catalogue actuel utilise les définitions de [model/grid-catalog.js](model/grid-catalog.js) et le moteur de [model/grid.js](model/grid.js). Le jeu et le solveur évaluent la formule de chaque niveau sur la grille avec [model/grid-goal.js](model/grid-goal.js).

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
| Croisement à 1 wagon | 6 / 7 | 2 | 10 |
| Croisement à 2 wagons | 10 / 11 | 2 | 16 |
| Croisement à 3 wagons | 14 / 15 | 2 | 22 |
| Pont bas | | | 18 |
| Y · garage court | | | 20 |
| Y · tiroir gauche court | | | 23 |
| Petit évitement | | | 25 |
| Pont à trois wagons | | | 23 |
| Tiroirs décalés | | | 26 |
| Grand évitement | | | 52 |

Les trois croisements commencent et se terminent en butée dans les démonstrations. Les voies principales gardent une graduation libre côté aiguillage lors des placements les plus encombrants de la manœuvre. En jeu, chaque rame reformée doit être entièrement sur sa voie d’arrivée.

Pour recalculer une trace, `node scripts/solve-grid.mjs bridge --clear` utilise le solveur JavaScript et exige une arrivée dégagée. La commande `node scripts/solve-grid.mjs crossing-one --parking` produit la solution minimale et le dégagement de fin. Pour les croisements plus volumineux, le solveur hors ligne compacte les occupations. Sa recherche par couleurs fournit une borne inférieure, puis la recherche exacte garde les identités des wagons et leur ordre final. Le navigateur rejoue la trace sans requérir cet outil.

```sh
mkdir -p artifacts
g++ -std=c++20 -O3 scripts/solve-crossings.cpp -o artifacts/solve-crossings
artifacts/solve-crossings 2 10 11 1 bfs 2 clear > artifacts/croisement-2.txt
node scripts/solve-grid.mjs crossing-two artifacts/croisement-2.txt --clear
artifacts/solve-crossings 3 14 15 1 colors 2 clear > artifacts/croisement-3.txt
node scripts/solve-grid.mjs crossing-three artifacts/croisement-3.txt --clear
```

## Campagne de génération locale

Avec Node.js et un compilateur C++20, cette commande explore une tranche de réseaux sans lancer le site.

```sh
node scripts/generate-levels.mjs --cases 2460 --units 12 --out artifacts/level-search
```

Les familles sont planaires par construction. La recherche utilise une locomotive de 1 ou 2 unités et deux ou trois wagons d’une unité, avec des attelages symétriques. Elle calcule les distances vers des objectifs de voie, puis classe les départs dégagés selon le nombre minimal de manœuvres, la taille du réseau et les voies que toutes les solutions minimales empruntent.

Chaque cas terminé est écrit dans `cases/` et repris à la relance. Augmentez `--units` et `--cases` pour poursuivre au-delà de cette tranche. `--states` borne le nombre de configurations par cas, `--goals` le nombre d’objectifs testés par réseau et `--verify` le nombre de candidats rejoués avec le moteur du jeu. Le rapport `campaign.json` contient les résultats et les traces de rejeu vérifiées.

Le profil étendu ajoute des réseaux planaires à trois aiguillages et à deux évitements. Cette tranche examine 24 600 combinaisons de réseau et de matériel jusqu’à 14 unités, avec six lots calculés en parallèle.

```sh
node scripts/generate-levels.mjs --profile extended --cases 24600 --units 14 --jobs 6 --verify 24 --out artifacts/level-search-x10
```

La campagne générale explore 2 460 000 configurations planaires avec une locomotive et un à trois wagons. Elle compare les candidats à la médiane des meilleures distances relevées sur des réseaux de même nombre de voies, longueur totale et nombre de wagons. Elle privilégie les candidats dont toutes les solutions minimales empruntent chaque voie.

```powershell
pwsh -File scripts/general-campaign.ps1 Start
pwsh -File scripts/general-campaign.ps1 Status
```

`Start` lance la recherche en arrière-plan ou la reprend au dernier lot sauvegardé. Le fichier `artifacts/level-search-x100/progress.json` contient l’avancement et les meilleurs candidats. `campaign.json` contient le rapport final et les vérifications faites avec le moteur du jeu.

La seconde campagne compte une étape par convoi déplacé. Une marche arrière ou un changement de voie compte dans la même étape tant que le convoi reste attelé de la même façon. Le parcours échantillonne aussi des réseaux où une section est réservée à la locomotive. Les records sont suivis par nombre de wagons et les meilleurs candidats sont vérifiés avec le moteur de jeu.

```powershell
pwsh -File scripts/offline-search.ps1 Start
pwsh -File scripts/offline-search.ps1 Status
```

Ces commandes lancent ou suivent les deux recherches. `artifacts/level-search-consists/progress.json` contient la progression et les records, et `artifacts/puzzle-similarity/progress.json` compare les réseaux du catalogue, les sous-réseaux et les séquences de replay à renommage près. Le comparatif porte sur les solutions enregistrées. Une ressemblance entre deux séquences constitue une piste à examiner.

## GitHub Pages

Dépôt : https://github.com/ThomasCabaret/train-puzzles

Adresse : https://thomascabaret.github.io/train-puzzles/

Le workflow `.github/workflows/pages.yml` vérifie le code, exécute les tests, construit le site et publie `dist/` à chaque push sur `main`.

Si Pages n’est pas encore activé :

1. Ouvrir [Settings → Pages](https://github.com/ThomasCabaret/train-puzzles/settings/pages).
2. Dans **Build and deployment**, choisir **Source : GitHub Actions**.
3. Ouvrir [Actions](https://github.com/ThomasCabaret/train-puzzles/actions), sélectionner **Test and deploy GitHub Pages**, puis **Run workflow** sur `main` si nécessaire.

Aucune clé de déploiement ni secret à configurer. Tous les chemins du site sont relatifs pour fonctionner sous `/train-puzzles/`.

### Mesure d’audience facultative

1. Créer un compte [GoatCounter](https://www.goatcounter.com/signup) et choisir le nom du compte. Dans ses réglages de collecte, conserver les totaux agrégés et laisser l’enregistrement des visites individuelles désactivé. Les détails de localisation et de navigateur sont facultatifs. [Données collectées par GoatCounter](https://www.goatcounter.com/help/privacy)
2. Créer la variable de dépôt publique `GOATCOUNTER_SITE` avec la valeur `thomascabaret` dans **Settings → Secrets and variables → Actions → Variables → New repository variable**. [Réglages du dépôt](https://github.com/ThomasCabaret/train-puzzles/settings/variables/actions)
3. Le prochain push de cette version sur `main` déclenche le déploiement avec la collecte activée. Si cette version est déjà sur `main`, cliquer sur **Run workflow** après l’ajout de la variable. Pour désactiver la collecte, retirer la variable et relancer le déploiement. [Workflow Pages](https://github.com/ThomasCabaret/train-puzzles/actions/workflows/pages.yml)

Les chemins `/puzzles/<id>` et `/tutorial` correspondent aux visites. Les événements `puzzles/<id>/started` et `puzzles/<id>/solved` comptent la première action de jeu et la première victoire depuis l’ouverture ou un redémarrage du puzzle. Recharger la page et rejouer peut compter un nouvel essai. Les démos, les cartes du tutoriel et les niveaux en essai sont hors des compteurs de jeu. Les deux langues alimentent les mêmes compteurs. Le site envoie uniquement un identifiant de puzzle et le type d’action, sans historique de jeu ni identifiant de joueur.

## Sources et dessins

Les énoncés sont attribués à Transum dans le jeu et dans le dossier documentaire. Les dessins SVG et l’interface sont créés pour ce projet. Les originaux téléchargés pour le relevé restent dans `docs/reference/`, ignorés par Git ; ils ne sont pas publiés avec le site.

Les [états raffinés et dégagements](docs/PRESENTATION_REFINEMENT.md) expliquent les positions d’intérêt explicites, la correction de la jonction du pont et les vérifications de collision du dessin. `npm run bridge:check` recherche une solution fraîche et vérifie aussi le rejeu par les destinations du joueur.

Les [deux variantes du Y](docs/Y_PUZZLES.md) sont recherchées avec `npm run school:check`, puis réalisées par retour arrière sur les destinations des joueurs. Leurs voies écartées et les collisions des corps sont vérifiées pendant le rejeu complet.
