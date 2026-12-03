import { buffer, link, turnout } from './network.js';
import { group, member } from './examples.js';

const port = (junction, name = 'end') => ({ junction, port: name });
const track = (id, from, to, length) => ({ id, from, to, length });
const wagonIds = ['W1', 'W2', 'W3'];

// Each pair gives a segment and the number of units from its first port.
function level({ id, title, labels, junctions, segments, engine, start, finish, touch = {}, allowedFinalEnds = [] }) {
  const vehicles = ['L', ...wagonIds.slice(0, start.length - 1)];
  const stock = vehicles.map((id, i) => ({ id, kind: i ? 'wagon' : 'engine', length: i ? 1 : engine }));
  const initial = {
    version: 1, puzzle: id,
    groups: start.map(([segment], i) => group(vehicles[i], [member(vehicles[i])], segment)),
    tracks: Object.fromEntries(Object.entries(touch).map(([segment, order]) =>
      [segment, { order: order.map(group => ({ group, step: 0 })), separation: ['touch'] }]))
  };
  return {
    id, title, labels, allowedFinalEnds,
    definition: { id, version: 1, junctions, segments, stock },
    initial,
    placement: Object.fromEntries(start.map(([, offset], i) => [vehicles[i], offset])),
    goal: { type: 'all', goals: finish.map((segment, i) => ({ type: 'onSegment', vehicle: vehicles[i], segment })) }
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

export const campaignLevels = {
  'petit-evitement': level({
    id: 'petit-evitement', title: 'Le petit évitement', ...passingLoop([1, 2, 1, 4]), engine: 1,
    start: [['lower', 2], ['lower', 1], ['right', 1]], touch: { lower: ['W1', 'L'] },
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
    engine: 2, start: [['base', 1], ['right', 1], ['right', 0], ['left', 1]], touch: { right: ['W2', 'W1'] },
    finish: ['base', 'left', 'right', 'base'], allowedFinalEnds: ['J']
  }),
  'tiroirs-decales': level({
    id: 'tiroirs-decales', title: 'Les tiroirs décalés',
    labels: { middle: 'Liaison centrale', a: 'Tiroir A', b: 'Tiroir B', c: 'Tiroir C', d: 'Tiroir D' },
    junctions: [turnout('J', 'a', ['b', 'middle']), turnout('K', 'c', ['d', 'middle']), ...['A', 'B', 'C', 'D'].map(buffer)],
    segments: [
      track('middle', port('J', 'middle'), port('K', 'middle'), 1),
      track('a', port('J', 'a'), port('A'), 2), track('b', port('J', 'b'), port('B'), 2),
      track('c', port('K', 'c'), port('C'), 3), track('d', port('K', 'd'), port('D'), 3)
    ],
    engine: 1, start: [['b', 1], ['c', 1], ['a', 1], ['d', 1]],
    finish: ['c', 'c', 'middle', 'a'], allowedFinalEnds: ['J', 'K']
  }),
  'grand-evitement': level({
    id: 'grand-evitement', title: 'Le grand évitement', ...passingLoop([2, 2, 3, 5]), engine: 2,
    start: [['lower', 1], ['right', 1], ['lower', 3], ['upper', 1]], touch: { lower: ['L', 'W2'] },
    finish: ['lower', 'upper', 'lower', 'left']
  })
};
