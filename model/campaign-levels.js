import { buffer, link, turnout } from './network.js';
import { group, member } from './examples.js';

const port = (junction, name = 'end') => ({ junction, port: name });
const track = (id, from, to, length) => ({ id, from, to, length });
const wagonIds = ['W1', 'W2', 'W3'];

// Each pair gives a segment and the number of units from its first port.
function level({ id, title, labels, junctions, segments, engine, start, finish, goal, touch = {}, allowedFinalEnds = [] }) {
  const vehicles = ['L', ...wagonIds.slice(0, start.length - 1)];
  const stock = vehicles.map((id, i) => ({ id, kind: i ? 'wagon' : 'engine', length: i ? 1 : engine }));
  const initial = {
    version: 1, puzzle: id,
    groups: start.map(([segment, , forward = true], i) => group(vehicles[i], [member(vehicles[i], forward)], segment)),
    tracks: Object.fromEntries(Object.entries(touch).map(([segment, order]) =>
      [segment, { order: order.map(group => ({ group, step: 0 })), separation: ['touch'] }]))
  };
  return {
    id, title, labels, allowedFinalEnds,
    definition: { id, version: 1, junctions, segments, stock },
    initial,
    placement: Object.fromEntries(start.map(([, offset], i) => [vehicles[i], offset])),
    goal: goal ?? { type: 'all', goals: finish.map((segment, i) => ({ type: 'onSegment', vehicle: vehicles[i], segment })) }
  };
}

function passingLoop(lengths) {
  const [left, right, upper, lower] = lengths;
  return {
    labels: { left: 'Tiroir gauche', right: 'Tiroir droit', upper: 'Voie du haut', lower: 'Voie du bas' },
    junctions: [turnout('J', 'left', ['upper', 'lower']), turnout('K', 'right', ['upper', 'lower']), buffer('L'), buffer('R')],
    segments: [
      track('left', port('J', 'left'), port('L'), left), track('right', port('K', 'right'), port('R'), right),
      track('upper', port('J', 'upper'), port('K', 'upper'), upper),
      track('lower', port('J', 'lower'), port('K', 'lower'), lower)
    ]
  };
}

function triangle(lengths, through = false) {
  const [jk, km, mj, a, b, c] = lengths;
  return {
    labels: { jk: 'Arc AB', km: 'Arc BC', mj: 'Arc AC', a: 'Tiroir A', b: 'Tiroir B', c: 'Tiroir C' },
    junctions: [
      through ? turnout('J', 'jk', ['a', 'mj']) : turnout('J', 'a', ['jk', 'mj']),
      turnout('K', 'b', ['jk', 'km']), turnout('M', 'c', ['km', 'mj']), ...['A', 'B', 'C'].map(buffer)
    ],
    segments: [
      track('jk', port('J', 'jk'), port('K', 'jk'), jk),
      track('km', port('K', 'km'), port('M', 'km'), km),
      track('mj', port('M', 'mj'), port('J', 'mj'), mj),
      track('a', port('J', 'a'), port('A'), a), track('b', port('K', 'b'), port('B'), b),
      track('c', port('M', 'c'), port('C'), c)
    ]
  };
}

export const campaignLevels = {
  'petit-evitement': level({
    id: 'petit-evitement', title: 'Le petit évitement', ...passingLoop([1, 2, 1, 4]), engine: 1,
    labels: { left: 'Tiroir rouge', right: 'Tiroir bleu', upper: 'Voie du haut', lower: 'Voie de garage' },
    start: [['lower', 2], ['left', 0], ['right', 1]],
    finish: ['lower', 'right', 'left'], allowedFinalEnds: ['J']
  }),
  'pont-trois-wagons': level({
    id: 'pont-trois-wagons', title: 'Le pont à trois wagons',
    labels: { base: 'Voie principale', left: 'Arc gauche', bridge: 'Sous le pont', right: 'Arc droit' },
    junctions: [turnout('J', 'left', ['base', 'right']), link('U', 'left', 'bridge'), link('V', 'bridge', 'right'), buffer('B')],
    segments: [
      track('base', port('J', 'base'), port('B'), 3), track('left', port('J', 'left'), port('U', 'left'), 4),
      { ...track('bridge', port('U', 'bridge'), port('V', 'bridge'), 1), admits: { kinds: ['engine'] } },
      track('right', port('V', 'right'), port('J', 'right'), 3)
    ],
    engine: 2, start: [['base', 1], ['right', 1], ['right', 0], ['left', 3]], touch: { right: ['W2', 'W1'] },
    goal: { type: 'all', goals: [
      { type: 'onSegment', vehicle: 'W3', segment: 'base' },
      // Start reading just after the bridge and stop before crossing it again.
      { type: 'orderOnRoute', route: [{ segment: 'right', direction: 1 }, { segment: 'left', direction: 1 }],
        order: ['W2', 'L', 'W1'] }
    ] }
  }),
  'tiroirs-decales': level({
    id: 'tiroirs-decales', title: 'Les tiroirs décalés',
    labels: { middle: 'Liaison centrale', a: 'Tiroir jaune', b: 'Voie de garage', c: 'Tiroir bleu', d: 'Tiroir rouge' },
    junctions: [turnout('J', 'a', ['b', 'middle']), turnout('K', 'c', ['d', 'middle']), ...['A', 'B', 'C', 'D'].map(buffer)],
    segments: [
      track('middle', port('J', 'middle'), port('K', 'middle'), 1),
      track('a', port('J', 'a'), port('A'), 2), track('b', port('J', 'b'), port('B'), 2),
      track('c', port('K', 'c'), port('C'), 3), track('d', port('K', 'd'), port('D'), 3)
    ],
    engine: 1, start: [['b', 1], ['c', 2], ['a', 1], ['d', 2]],
    finish: ['b', 'c', 'd', 'a']
  }),
  'grand-evitement': level({
    id: 'grand-evitement', title: 'Le grand évitement', ...passingLoop([2, 2, 3, 5]), engine: 2,
    start: [['left', 0, false], ['right', 1], ['lower', 2], ['upper', 1]],
    finish: ['right', 'upper', 'lower', 'left'], allowedFinalEnds: ['K']
  }),
  'tiroirs-en-chaine': level({
    id: 'tiroirs-en-chaine', title: 'Les tiroirs en chaîne',
    labels: { west: 'Liaison ouest', east: 'Liaison est', a: 'Tiroir jaune', b: 'Voie de garage', c: 'Tiroir rouge', d: 'Tiroir D', e: 'Tiroir bleu' },
    junctions: [
      turnout('J', 'a', ['b', 'west']), turnout('K', 'west', ['east', 'c']), turnout('M', 'e', ['d', 'east']),
      ...['A', 'B', 'C', 'D', 'E'].map(buffer)
    ],
    segments: [
      track('west', port('J', 'west'), port('K', 'west'), 1),
      track('east', port('K', 'east'), port('M', 'east'), 1),
      track('a', port('J', 'a'), port('A'), 2), track('b', port('J', 'b'), port('B'), 2),
      track('c', port('K', 'c'), port('C'), 3), track('d', port('M', 'd'), port('D'), 2),
      track('e', port('M', 'e'), port('E'), 2)
    ],
    engine: 1, start: [['b', 1], ['c', 2], ['e', 1], ['a', 1]],
    finish: ['b', 'e', 'c', 'a'], allowedFinalEnds: ['K', 'M']
  }),
  'triangle-rebroussement': level({
    id: 'triangle-rebroussement', title: 'Le triangle à rebroussement',
    ...triangle([1, 1, 3, 2, 1, 3], true),
    labels: { jk: 'Arc gauche', km: 'Arc droit', mj: 'Arc du bas', a: 'Tiroir jaune', b: 'Tiroir bleu', c: 'Tiroir rouge' },
    engine: 1, start: [['mj', 1, false], ['b', 0], ['a', 1], ['c', 2]],
    finish: ['mj', 'b', 'c', 'a'], allowedFinalEnds: ['K']
  }),
  'triangle-compact': level({
    id: 'triangle-compact', title: 'Le triangle compact',
    ...triangle([1, 1, 3, 3, 1, 3]),
    labels: { jk: 'Arc gauche', km: 'Arc droit', mj: 'Arc bleu', a: 'Tiroir rouge', b: 'Voie de garage', c: 'Tiroir jaune' },
    engine: 1, start: [['mj', 1], ['b', 0], ['c', 2], ['a', 2]],
    finish: ['b', 'mj', 'a', 'c'], allowedFinalEnds: ['K', 'M']
  }),
  'triangle-deux-wagons': level({
    id: 'triangle-deux-wagons', title: 'Le triangle à deux wagons',
    ...triangle([1, 4, 4, 2, 1, 1]),
    labels: { jk: 'Arc nord', km: 'Arc est', mj: 'Arc ouest', a: 'Tiroir rouge', b: 'Tiroir bleu', c: 'Voie de garage' },
    engine: 1, start: [['c', 0], ['a', 1], ['b', 0]],
    finish: ['c', 'b', 'a'], allowedFinalEnds: ['K', 'M']
  })
};
