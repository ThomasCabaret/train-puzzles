# Les Aiguilleurs

Un atelier de casse-têtes ferroviaires jouable dans un navigateur. Application statique en français, sans compte, sans serveur applicatif, sans dépendance de production et sans ressource externe à charger.

Le **croisement** utilise le moteur logique et une interface à la souris : attelages sur le plateau, destinations fantômes et manœuvres animées. Une partie complète est vérifiée via les mêmes opérations que l’interface. Le **pont bas** utilise désormais le même moteur et les mêmes contrôles à la souris sur `bridge.html`. Les deux versions du **Y** sont jouables sur `school.html` et `school-triangle.html`, avec leurs restrictions distinctes et leurs solutions animées. Les autres énoncés sont inventoriés dans [docs/SOURCES.md](docs/SOURCES.md) et [docs/transum-inventory.json](docs/transum-inventory.json).

Le croisement vient de [Passing Trains, Transum](https://www.transum.org/software/shunting/Puzzles.asp). La [précision de l’auteur](https://www.transum.org/Software/SW/Starter_of_the_day/starter_January9.ASP) exige de restituer les rames et de ne pas supposer que deux wagons tiennent dans le garage. Notre métrique choisie est donc locomotive 1, wagon 2, garage 3 ; les voies principales non cotées mesurent 12 et 16. Le modèle et le dessin restent indépendants.

Les [autres versions du classique](docs/CROSSING_VARIANTS.md) précisent des règles différentes et incluent une formulation à *n* wagons. L’attelage entre locomotives et la traction d’une locomotive par l’autre restent des conventions de notre adaptation. Le plateau occupe maintenant le centre de l’écran ; les corps des véhicules sont séparés et seuls leurs petits attelages se rejoignent.

## Jouer

1. Cliquer sur une locomotive ou un wagon : sa composante attelée est sélectionnée, le véhicule cliqué est mis en évidence.
2. Survoler les repères numérotés ou leurs boutons pour voir le convoi fantôme à destination, puis cliquer sur le fantôme, son repère ou son bouton.
3. Le convoi suit les rails, règle les aiguillages libres et change de sens si nécessaire. Les autres véhicules restent immobiles.
4. Cliquer sur un point plein entre deux véhicules pour dételer ; un point creux au contact permet de ratteler. Un wagon sans moteur doit être attelé avant de bouger.
5. **Annuler** ou Ctrl/Cmd Z revient sur toute la dernière manœuvre ou le dernier attelage. La partie se sauvegarde sur cet appareil.

Sur téléphone, le plateau défile horizontalement pour conserver des véhicules lisibles.

Sous les objectifs, déplier **Un petit coup de pouce…**, puis cliquer sur **Voir la solution** pour regarder la résolution animée du puzzle choisi. La démonstration repart du début et joue aussi les attelages. **Revenir à ma partie** (ou Annuler) restaure la partie d’origine ; la démonstration ne l’écrase pas. Une lecture accélérée et une transcription des étapes sont disponibles.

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

Le premier moteur à cellules, conservé comme archive dans `classic.html`, est décrit dans [docs/ENGINE.md](docs/ENGINE.md). Ses définitions se trouvent dans `src/puzzles.js` ; les deux puzzles publiés utilisent désormais `model/examples.js`.

Un **moteur logique exécutable, sans géométrie**, est implémenté dans `model/`. Il construit les états symboliques, génère les déplacements légaux, attelle et dételle, puis recherche et rejoue des solutions depuis les seuls états initiaux. Il conserve les orientations, les longueurs et les contraintes de position relative, sans cellules ni coordonnées graphiques. Voir le [modèle d’état](docs/STATE_MODEL.md), le [moteur et son API](docs/LOGICAL_ENGINE.md) et le [contrat de données](model/types.d.ts).

```sh
npm run model:check                         # valider les cinq états initiaux
npm run logic:solve -- low-bridge           # chercher puis rejouer une solution
npm run logic:solve -- school-triangle
npm run crossing:check                      # partie complète via les destinations de l’interface
```

Les tests recherchent réellement des solutions au pont bas et au triangle. Pour le croisement, ils rejouent la stratégie de `presentation/solution.js`, également utilisée par la démonstration facultative, avec les destinations locales et les points d’attelage. Ils vérifient les débuts et fins des animations et l’immobilité des autres véhicules. Le solveur global reste distinct du planificateur local. Voir [l’architecture de l’interface](docs/MOUSE_ENGINE.md).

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
