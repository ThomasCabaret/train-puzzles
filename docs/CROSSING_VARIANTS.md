# Croisements de trains : variantes et règles attestées

Relevé complémentaire du 3 décembre 2026. Même famille de puzzles ne signifie pas mêmes règles ; les conventions de ces références ne sont pas fusionnées dans l’instance jouable.

| Référence | Garage et composition | Attelages, poussée et objectifs |
| --- | --- | --- |
| [Transum — Passing Trains](https://www.transum.org/software/shunting/Puzzles.asp) et [précisions du 9 janvier](https://www.transum.org/Software/SW/Starter_of_the_day/starter_January9.ASP) | Deux trains de deux wagons ; une locomotive et un wagon peuvent tenir dans le garage | Pousser et tirer par l’avant et l’arrière est explicitement permis. La composition initiale doit être restituée. Deux wagons dans le garage ne doivent pas être supposés possibles. Le texte ne précise pas explicitement l’attelage locomotive–locomotive ni la traction d’une locomotive par l’autre. |
| [Carl Arendt — Let’s begin with a classic puzzle, janvier 2006](https://www.carendt.com/small-layout-scrapbook/page-45-january-2006/) | Une rame à un wagon et l’autre à deux ; garage pour **un seul véhicule**, locomotive ou wagon | L’attelage d’un wagon à l’avant d’une locomotive est interdit, mais la poussée à l’avant est autorisée. Cette différence exige de distinguer contact et attelage dans le moteur. |
| [Polycopié hébergé à NYU, §4.4, question 2, p.65](https://cs.nyu.edu/~shasha/papers/thought/222book.pdf#page=75) — « A variation of a Sam Loyd puzzle » | Exemple initial 3/4 wagons, puis question générale avec **n** wagons par train et variante **n / n−1** ; garage pour un seul véhicule | Attelage à l’avant d’une locomotive interdit ; cordes, perches et manœuvres lancées interdites ; ordre final des wagons conservé. L’exercice demande une récurrence pour le nombre d’attelages. |

La troisième référence confirme qu’il existe une formulation générale en fonction du nombre de wagons. Avec les règles de notre adaptation, le même procédé fonctionne pour chaque paire de trains de taille égale, en adaptant les grandes voies à la longueur des rames.

## Variante de jeu graduée

Le jeu propose un, deux ou trois wagons par rame. L’attelage est possible des deux côtés et entre locomotives. Il faut une locomotive motorisée pour déplacer un convoi. L’aiguillage doit être dégagé pour passer d’une branche à l’autre.

Les permissions concernant les locomotives sont des choix d’adaptation définis dans `model/examples.js`. Le garage est précédé d’une approche d’une graduation. L’occupation de l’approche réserve l’aiguillage et bloque le passage sur la voie principale.

Avec un garage utile d’une unité, chaque wagon de deux unités engage encore l’approche tant qu’il séjourne sur la branche. Les wagons conservent donc leur ordre relatif et les trains ne peuvent pas se croiser. Avec deux unités, on peut déposer un wagon entier à l’écart, faire passer l’autre rame, puis récupérer le wagon. La répétition de cette manœuvre reforme les deux trains dans leur ordre initial.

Pour `N` wagons par train, les placements les plus encombrants de la démonstration utilisent `4N + 1` unités à gauche et `4N + 2` à droite. Chaque voie conserve une graduation libre côté aiguillage lors de ces placements.
