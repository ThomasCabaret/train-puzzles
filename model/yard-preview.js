import { buffer, turnout } from './network.js';
import { group, member } from './examples.js';

const id = 'cour-des-six-wagons';
const port = (junction, name = 'end') => ({ junction, port: name });
const track = (id, from, to, length) => ({ id, from, to, length });

// Each pair of parked wagons starts at the far end of its garage.
const stock = [
  ['L', 'west', 0, 'west'],
  ['W1', 'east', 2, 'north'],
  ['W2', 'south', 2, 'north'],
  ['W3', 'north', 2, 'south'],
  ['W4', 'south', 1, 'south'],
  ['W5', 'east', 1, 'east'],
  ['W6', 'north', 1, 'east']
];

export const yardPreview = {
  id,
  title: 'La cour des six wagons',
  objective: 'Rangez les wagons sur les voies indiquées par leurs couleurs. Ramenez la locomotive sur sa voie de retour.',
  difficulty: 4,
  labels: {
    west: 'Retour locomotive', east: 'Orange et magenta', upperWest: 'Principale ouest', upperEast: 'Principale est',
    lowerWest: 'Évitement ouest', lowerEast: 'Évitement est', north: 'Bleu et rouge', south: 'Jaune et vert'
  },
  definition: {
    id, version: 1,
    junctions: [
      turnout('J', 'west', ['upper', 'lower']), turnout('K', 'east', ['upper', 'lower']),
      turnout('N', 'west', ['east', 'north']), turnout('S', 'east', ['west', 'south']),
      ...['W', 'E', 'H', 'A'].map(buffer)
    ],
    segments: [
      track('west', port('W'), port('J', 'west'), 2),
      track('east', port('K', 'east'), port('E'), 3),
      track('upperWest', port('J', 'upper'), port('N', 'west'), 1),
      track('upperEast', port('N', 'east'), port('K', 'upper'), 1),
      track('lowerWest', port('J', 'lower'), port('S', 'west'), 3),
      track('lowerEast', port('S', 'east'), port('K', 'lower'), 3),
      track('north', port('N', 'north'), port('H'), 3),
      track('south', port('S', 'south'), port('A'), 3)
    ],
    stock: stock.map(([id]) => ({ id, kind: id === 'L' ? 'engine' : 'wagon', length: 1 }))
  },
  initial: {
    puzzle: id, version: 1,
    groups: stock.map(([vehicle, segment]) => group(vehicle, [member(vehicle)], segment)),
    tracks: Object.fromEntries(['east', 'north', 'south'].map(segment => [
      segment, { order: stock.filter(s => s[1] === segment).toSorted((a, b) => a[2] - b[2]).map(([group]) => ({ group, step: 0 })),
        separation: ['touch'] }
    ]))
  },
  placement: Object.fromEntries(stock.map(([id, , offset]) => [id, offset])),
  goal: { type: 'all', goals: stock.map(([vehicle, , , segment]) => ({ type: 'onSegment', vehicle, segment })) }
};
