# Les Aiguilleurs

Un atelier de casse-têtes ferroviaires jouable dans un navigateur. Application statique en français, sans compte, sans serveur applicatif, sans dépendance de production et sans ressource externe à charger.

Deux premières adaptations des [classiques de Transum](https://www.transum.org/software/shunting/Puzzles.asp) servent à valider le moteur : **Le croisement** et **Le pont bas**. Leur solvabilité est vérifiée par des solutions légales rejouées en test. Les autres énoncés sont inventoriés dans [docs/SOURCES.md](docs/SOURCES.md) et [docs/transum-inventory.json](docs/transum-inventory.json). Les distances non cotées dans la source sont explicitées comme des choix d’adaptation. Un prototype du triangle reste hors catalogue tant que ses capacités et ses cibles exactes n’ont pas été validées ensemble.

## Jouer

1. Choisir un puzzle et une locomotive.
2. Maintenir **Avancer** ou **Reculer**, puis relâcher pour arrêter. Un appui bref fait un pas. Les touches gauche et droite fonctionnent aussi ; Espace arrête.
3. Cliquer sur les pastilles des aiguillages. Le tracé vert indique la voie ouverte. L’aiguillage doit être dégagé.
4. Approcher un wagon jusqu’au contact, puis utiliser **Atteler**. Cliquer sur les ciseaux entre deux véhicules sous le plateau pour dételer.
5. Utiliser les repères d’arrivée et les objectifs. **Annuler** ou Ctrl/Cmd Z revient sur la dernière manœuvre complète. La partie se sauvegarde sur cet appareil.

Sur téléphone, le plateau défile horizontalement pour conserver des véhicules lisibles.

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

Le premier moteur du jeu et ses choix de modélisation sont décrits dans [docs/ENGINE.md](docs/ENGINE.md). Les définitions initiales se trouvent dans `src/puzzles.js`.

Un **nouveau modèle d’état symbolique, sans géométrie**, est formalisé dans [docs/STATE_MODEL.md](docs/STATE_MODEL.md) et implémenté dans `model/`, avec son [contrat de données](model/types.d.ts). Il représente les orientations, attelages, parcours à cheval sur les aiguillages et contraintes continues de longueur. Quatre familles de Transum et les cas limites discutés sont vérifiés avec `npm run model:check`. Ce noyau valide des configurations ; le moteur de transitions et son adaptation graphique restent à construire. Il ne remplace pas encore le moteur du jeu publié.

## GitHub Pages

Dépôt : https://github.com/ThomasCabaret/train-puzzles

Adresse prévue : https://thomascabaret.github.io/train-puzzles/

Le workflow `.github/workflows/pages.yml` vérifie le code, exécute les tests, construit le site et publie `dist/` à chaque push sur `main`.

Si Pages n’est pas encore activé :

1. Ouvrir [Settings → Pages](https://github.com/ThomasCabaret/train-puzzles/settings/pages).
2. Dans **Build and deployment**, choisir **Source : GitHub Actions**.
3. Ouvrir [Actions](https://github.com/ThomasCabaret/train-puzzles/actions), sélectionner **Test and deploy GitHub Pages**, puis **Run workflow** sur `main` si nécessaire.

Aucune clé de déploiement ni secret à configurer. Tous les chemins du site sont relatifs pour fonctionner sous `/train-puzzles/`.

## Sources et dessins

Les énoncés sont attribués à Transum dans le jeu et dans le dossier documentaire. Les dessins SVG et l’interface sont créés pour ce projet. Les originaux téléchargés pour le relevé restent dans `docs/reference/`, ignorés par Git ; ils ne sont pas publiés avec le site.
