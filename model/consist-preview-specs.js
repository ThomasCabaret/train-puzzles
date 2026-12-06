export const consistPreviewSpecs = [
  {
    id: 'echange-trois-branches', title: 'L’échange sur trois branches', difficulty: 2,
    objective: 'Échangez le bleu et le rouge. Ramenez la locomotive et le jaune sur leur voie de retour.',
    links: [], garages: [[1, 3], [1, 3], [1, 3]], stems: [1],
    labels: ['Retour loco et jaune', 'Tiroir rouge', 'Tiroir bleu'],
    start: [[1, 2], [2, 1], [3, 1], [1, 1]], target: [1, 3, 2, 1],
    allowedFinalEnds: []
  },
  {
    id: 'deux-aiguillages-trois-wagons', title: 'Deux aiguillages, trois wagons', difficulty: 3,
    objective: 'Placez les wagons sur les voies de leur couleur et garez la locomotive avec le jaune.',
    links: [[1, 2, 1]], garages: [[1, 2], [1, 3], [2, 2], [2, 2]], stems: [1, 4],
    labels: ['Liaison centrale', 'Tiroir rouge', 'Tiroir de manœuvre', 'Tiroir jaune', 'Tiroir bleu'],
    start: [[5, 1], [3, 2], [2, 1], [3, 1]], target: [4, 5, 2, 4],
    allowedFinalEnds: ['J2']
  },
  {
    id: 'voie-longue-deux-boucles', title: 'La voie longue entre deux boucles', difficulty: 5,
    objective: 'Rangez chaque wagon sur la voie de sa couleur et ramenez la locomotive sur le grand arc.',
    links: [[1, 2, 1], [1, 3, 1], [1, 4, 1], [2, 3, 6], [2, 4, 1]],
    garages: [[3, 1], [4, 1]], stems: [2, 5, 6, 7],
    labels: ['Voie jaune', 'Arc A', 'Arc B', 'Grand arc', 'Voie bleue', 'Tiroir court', 'Tiroir rouge'],
    start: [[4, 2], [4, 1], [4, 4], [4, 3]], target: [4, 5, 7, 1],
    allowedFinalEnds: ['J1', 'J2', 'J4']
  },
  {
    id: 'boucle-deux-wagons', title: 'La boucle aux deux wagons', difficulty: 5,
    objective: 'Placez chaque wagon sur la voie de sa couleur et garez la locomotive sur la voie de garage.',
    links: [[1, 2, 1], [1, 3, 1], [2, 4, 1], [3, 4, 4]],
    garages: [[1, 1], [2, 2], [3, 1], [4, 1]], stems: [1, 1, 7, 8],
    labels: ['Voie rouge', 'Arc A', 'Arc B', 'Grand arc', 'Tiroir bleu', 'Tiroir A', 'Voie de garage', 'Tiroir B'],
    start: [[6, 1], [4, 1], [4, 2]], target: [7, 5, 1],
    allowedFinalEnds: ['J2', 'J3']
  },
  {
    id: 'detour-sous-le-pont', title: 'Le détour sous le pont', difficulty: 5, bridge: 2,
    objective: 'Placez chaque wagon sur la voie de sa couleur et garez la locomotive sur la voie de garage. Seule la locomotive passe sous le pont.',
    links: [[1, 2, 1], [1, 3, 1], [2, 4, 1], [3, 4, 2]],
    garages: [[1, 1], [2, 3], [3, 1], [4, 2]], stems: [1, 6, 4, 8],
    labels: ['Voie rouge', 'Sous le pont', 'Arc A', 'Arc B', 'Voie de garage', 'Tiroir A', 'Tiroir bleu', 'Tiroir B'],
    start: [[8, 1], [6, 2], [6, 1]], target: [5, 7, 1],
    allowedFinalEnds: ['J2', 'J3']
  },
  {
    id: 'triangle-compact-voie-commune', title: 'Le triangle compact · voie commune', difficulty: 6,
    objective: 'Garez le bleu dans son tiroir, le rouge et le jaune sur leur voie commune et la locomotive sur la voie de garage.',
    links: [[1, 2, 1], [1, 3, 1], [2, 3, 3]],
    garages: [[1, 1], [2, 3], [3, 3]], stems: [4, 5, 6],
    labels: ['Arc A', 'Arc B', 'Voie rouge et jaune', 'Tiroir court', 'Voie de garage', 'Tiroir bleu'],
    start: [[6, 2], [5, 1], [3, 1], [6, 1]], target: [5, 6, 3, 3],
    allowedFinalEnds: []
  }
];
