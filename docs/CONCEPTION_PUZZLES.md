# Conception des nouveaux puzzles

- **Dégager son propre attelage.** Un train qui revient par une boucle ne doit pas traverser un aiguillage alors que son autre extrémité ou l’un de ses attelages occupe encore ce point. Pour les nouveaux circuits, écarter les boucles franchissables sans rebroussement assez courtes pour qu’une même rame revienne ainsi sur elle-même. Ce critère s’applique à la sélection des niveaux.
- **Utiliser chaque voie.** Vérifier que la solution minimale jouée emprunte chaque tronçon. Si elle laisse une branche inutilisée, essayer de supprimer cette branche, fusionner les tronçons que son aiguillage séparait lorsque c’est possible, puis recalculer la solution.
- **Trier dans l’ordre des lettres.** Pour reprendre un problème de tri existant, attribuer A, B, C, etc. aux wagons dans leur ordre d’arrivée, puis appliquer ce même renommage au départ. Recalculer le minimum et le rejeu après la modification.
- **Signaler les restrictions sur le plan.** Lorsqu’une locomotive seule peut franchir une section à cause du gabarit, représenter le pont bas à l’endroit de la restriction.
