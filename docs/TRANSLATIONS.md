# Français et anglais

Le build publie les mêmes pages sous `/fr/` et `/en/`. Les anciennes adresses orientent vers l’anglais si le choix mémorisé ou l’ordre des langues du navigateur le demande. Le bouton de langue enregistre la préférence sur cet appareil. Les sauvegardes des puzzles sont communes aux deux langues.

Pour ajouter du texte, écrivez le français dans le HTML ou utilisez `t()` pour les messages JavaScript. Le tag `msg` permet de composer un message avec des valeurs variables et `markup` traduit les fragments HTML des dialogues. Ajoutez la version anglaise correspondante dans `src/i18n/`. Les clés `{0}`, `{1}` et les autres paramètres référencent les valeurs dans leur ordre d’origine.

Lancez `npm test` puis `npm run build`. Les tests vérifient les messages marqués dans le JavaScript et le build vérifie les textes et libellés accessibles des pages. `npm run dev` sert les deux langues sur le même port.
