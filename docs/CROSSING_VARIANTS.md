# Croisements de trains : variantes et règles attestées

Relevé complémentaire du 3 décembre 2026. Même famille de puzzles ne signifie pas mêmes règles ; les conventions de ces références ne sont pas fusionnées dans l’instance jouable.

| Référence | Garage et composition | Attelages, poussée et objectifs |
| --- | --- | --- |
| [Transum — Passing Trains](https://www.transum.org/software/shunting/Puzzles.asp) et [précisions du 9 janvier](https://www.transum.org/Software/SW/Starter_of_the_day/starter_January9.ASP) | Deux trains de deux wagons ; une locomotive et un wagon peuvent tenir dans le garage | Pousser et tirer par l’avant et l’arrière est explicitement permis. La composition initiale doit être restituée. Deux wagons dans le garage ne doivent pas être supposés possibles. Le texte ne précise pas explicitement l’attelage locomotive–locomotive ni la traction d’une locomotive par l’autre. |
| [Carl Arendt — Let’s begin with a classic puzzle, janvier 2006](https://www.carendt.com/small-layout-scrapbook/page-45-january-2006/) | Une rame à un wagon et l’autre à deux ; garage pour **un seul véhicule**, locomotive ou wagon | L’attelage d’un wagon à l’avant d’une locomotive est interdit, mais la poussée à l’avant est autorisée. Cette différence exige de distinguer contact et attelage dans le moteur. |
| [Polycopié hébergé à NYU, §4.4, question 2, p.65](https://cs.nyu.edu/~shasha/papers/thought/222book.pdf#page=75) — « A variation of a Sam Loyd puzzle » | Exemple initial 3/4 wagons, puis question générale avec **n** wagons par train et variante **n / n−1** ; garage pour un seul véhicule | Attelage à l’avant d’une locomotive interdit ; cordes, perches et manœuvres lancées interdites ; ordre final des wagons conservé. L’exercice demande une récurrence pour le nombre d’attelages. |

La troisième référence confirme qu’il existe une formulation générale en fonction du nombre de wagons. Elle ne justifie pas de remplacer les règles de Transum par celles de cette autre variante, ni d’affirmer que notre démonstration actuelle s’applique sans modification à tout nombre de wagons. Les longueurs des grandes voies doivent également être adaptées lorsque les rames grandissent.

## Instance actuellement publiée

La partie et la démonstration restent sur **deux wagons par rame**, avec les conventions déjà utilisées : attelages des deux côtés et entre locomotives, déplacement d’un convoi contenant au moins une locomotive motorisée, poussée attelée et aiguillage changé seulement après dégagement.

Les deux permissions concernant les locomotives sont des **choix d’adaptation**, désormais indiqués dans `model/examples.js` et dans les règles du jeu. Les références complémentaires ci-dessus ne les rendent pas rétroactivement explicites chez Transum. Le garage plein n’interdit pas à lui seul le passage principal ; c’est l’occupation de la jonction par une rame qui traverse plusieurs segments qui réserve la route.

Une approche de dégagement de longueur 2, réservant l’aiguillage lorsqu’elle est occupée, est maintenant distincte du garage utile. Voir [le raffinement](PRESENTATION_REFINEMENT.md).

La métrique 1/2/3 (locomotive/wagon/garage) et les grandes voies 12/16 restent des cotes choisies, pas des mesures du dessin. Une autre instance pourra imposer des compatibilités d’attelage, des règles de contact ou des capacités par composition différentes.
