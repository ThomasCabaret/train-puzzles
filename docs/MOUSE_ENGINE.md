# Le croisement : logique, réalisation et souris

## Source et instance retenue

Le problème est **Passing Trains**, sur [Classic Shunting Puzzles, Transum](https://www.transum.org/software/shunting/Puzzles.asp), avec son [dessin original](https://www.transum.org/software/shunting/Shunting1.png). Il n’a pas été inventé à partir de la description de l’utilisateur.

La [page du 9 janvier](https://www.transum.org/Software/SW/Starter_of_the_day/starter_January9.ASP) précise les règles dans une réponse de Transum : poussée et traction possibles des deux côtés, retour aux formations initiales, et aucune solution ne doit supposer que deux wagons tiennent dans le garage. La première adaptation à véhicules égaux permettait cette dernière possibilité ; elle a été remplacée pour le croisement publié.

L’instance choisie dans `model/examples.js` a quatre segments (dont une approche réservant les points), un aiguillage, deux locomotives de longueur 1 et quatre wagons de longueur 2. Le garage mesure 3 ; la voie gauche 12 et la droite 16. Le schéma n’étant pas coté, ces rapports sont des choix d’adaptation. Une locomotive et un wagon tiennent dans le garage ; deux wagons n’y tiennent pas. L’ordre, la composition et le sens des rames finales sont contrôlés par les objectifs. Une stratégie légale complète est vérifiée en test avec ces cotes.

## Quatre objets distincts

| Objet | Contenu | Fichier |
| --- | --- | --- |
| Réseau et état logique | Ports, capacités, orientations, groupes attelés, ordres et zones atteignables | `model/` |
| Pose réelle | Une marge métrique par convoi, séparée de l’état logique | `presentation/placement.js` |
| Plan local | Succession de mouvements du seul convoi sélectionné et réalisation continue compatible | `presentation/planner.js` |
| Scène dessinée | Polylignes, chemins de véhicules, extrémités, couleurs et textes SVG | `presentation/scene.js` |

`CrossingSession`, dans `presentation/session.js`, relie ces objets, valide les opérations, conserve l’historique et sérialise la partie. Le navigateur importe ces modules directement. `src/crossing-app.js` gère les événements de la souris, les fantômes et le temps de l’animation ; il ne décide pas de la légalité d’une manœuvre.

Le dessin raccourcit les corps en pixels le long de leur polyligne, sans changer l’encombrement métrique des véhicules. Chaque extrémité équipée porte une courte tige et un disque ; seuls ces disques se rejoignent au contact. La scène fournit ces crochets avec les corps, y compris pendant une animation et dans les fantômes. Le plateau est centré sur toute la largeur disponible, avec la navigation au-dessus et les destinations, objectifs et précisions en dessous.

## Du clic au fantôme

Cliquer sur un véhicule met en évidence toute sa composante attelée, avec un accent sur le véhicule cliqué. Un wagon isolé est sélectionnable, mais reste immobile tant qu’il n’a pas de locomotive. Les liaisons pleines sont des dételages possibles ; les points creux sont des attelages réellement disponibles au contact, calculés sur la pose courante.

Le planificateur conditionne temporairement l’état logique sur les marges réelles de départ. Il explore les translations légales du même groupe dans les deux sens, y compris les inversions nécessaires pour passer d’une branche du Y à l’autre. Il ne déplace aucun autre groupe et ne modifie aucun attelage. Il propose des stationnements, des contacts et des attelages placés sur la jonction pour permettre un dételage utile.

Le placement préféré d’un convoi sur un tronçon est centré dans son intervalle libre, puis ajusté aux contraintes. Ce choix ne recale jamais les véhicules immobiles. Les poses servent à la présentation ; elles ne discrétisent pas les mouvements autorisés par le moteur logique. Une borne de recherche locale est signalée au lieu d’être interprétée comme une impossibilité.

Les repères numérotés évitent de superposer toutes les silhouettes. Le survol d’un repère ou d’un bouton montre le convoi fantôme correspondant, puis le clic sur sa silhouette, son repère ou son bouton lance la manœuvre.

## Animation sans saut

On reconstruit les poses intermédiaires **à rebours depuis l’arrivée**, en imposant pour chaque translation la relation entre sa marge de départ et sa marge d’arrivée. La première pose reste celle réellement affichée. Les gardes et les changements d’orientation de notation sont conservés ; aucune nouvelle pose de départ commode n’est choisie à chaque étape.

Chaque véhicule est ensuite projeté le long du parcours dirigé de sa translation. Le tracé de son corps comprend les sommets des polylignes et les jonctions traversées : il ne coupe pas en diagonale entre deux voies. Pour aller de la voie gauche au garage, on anime d’abord le trajet gauche → droite, jusqu’au dégagement, puis droite → garage. Une inversion change le mouvement, pas l’avant intrinsèque du véhicule.

Les attelages et dételages transforment les variables de marge sans translation. L’annulation porte sur une destination complète ou un attelage ; pendant une animation, elle ramène au départ de la manœuvre. La sauvegarde en cours d’animation conserve le dernier état validé.

## Vérification

```sh
npm test
npm run crossing:check
```

`tests/crossing-mouse.test.mjs` contrôle la capacité du garage, les attelages sans déplacement, la sauvegarde, l’annulation, le trajet en deux étapes vers le garage, et une partie complète via les destinations et attelages publics. Chaque début et fin d’animation doit coïncider avec la pose logique réalisée, et les véhicules non sélectionnés restent immobiles entre ces instants.

La partie de référence comporte 37 interactions, dont 21 choix de destination. La stratégie est dans `presentation/solution.js` ; `tests/helpers/play-crossing.mjs` la rejoue sur une autre session. Elle appelle le planificateur local, elle n’écrit pas les positions et n’importe pas l’ancien moteur. C’est une stratégie connue, pas un solveur global automatique ni une preuve de minimalité. Le rapport détaillé est écrit dans `artifacts/crossing-mouse-report.json`.

Le menu replié **Un petit coup de pouce…** propose **Voir la solution** pour ce puzzle seulement. Les mouvements passent par l’animateur habituel et les attelages sont mis en évidence avant leur bascule. La lecture peut être accélérée. La session du joueur est conservée séparément de la démonstration, y compris pour l’historique et la sauvegarde ; **Revenir à ma partie**, Annuler ou Ctrl Z la restaure. Un rechargement pendant ou après la démonstration retrouve également la partie du joueur.

Les contrôles navigateur portent sur la sélection, les points d’attelage, un clic sur le fantôme du garage, son animation en deux étapes, l’annulation, la sauvegarde après rechargement, la largeur mobile et la navigation vers le pont bas. Le pont bas utilise le même contrôleur sur `bridge.html` ; voir [son raffinement](PRESENTATION_REFINEMENT.md).

## Limite volontaire de cette étape

Le planificateur ne va pas chercher une locomotive tout seul pour prendre en charge un wagon détaché. Le joueur approche la locomotive par ses destinations puis clique sur le point d’attelage. Aucun dételage, rattelage ou déplacement d’un autre convoi n’est effectué implicitement. La poussée sans attelage reste séparée de ce premier cas. Le pont et les deux variantes du Y utilisent maintenant le même contrôleur, avec leurs catalogues de positions propres ; voir [Y_PUZZLES.md](Y_PUZZLES.md).
