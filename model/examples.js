import { buffer, turnout, link } from './network.js';

const source = 'https://www.transum.org/software/shunting/Puzzles.asp';
const end = (junction, port = 'end') => ({ junction, port });
const edge = (id, from, to, length, admits) => ({ id, from, to, length, ...(admits ? { admits } : {}) });
const vehicle = (id, kind = 'wagon', length = 1) => ({ id, kind, length });
export const member = (vehicle, forward = true) => ({ vehicle, forward });
export const group = (id, members, segment, direction = 1) => ({ id, members, path: [{ segment, direction }], cuts: [] });
const initial = (puzzle, groups, other = {}) => ({ version: 1, puzzle, groups, ...other });

const crossing = {
  id: 'passing-trains', source, title: 'Passing Trains',
  assumptions: ['Véhicules de longueur 1 ; garage de longueur 2.', 'Les grandes voies, non cotées par Transum, mesurent ici 8 et 10.', 'Attelages possibles aux deux extrémités ; rames initiales attelées.'],
  definition: {
    version: 1, id: 'passing-trains', unit: 'longueur d’un wagon',
    junctions: [buffer('W'), buffer('E'), buffer('S'), turnout('J', 'stem', ['main', 'siding'])],
    segments: [edge('west', end('W'), end('J', 'main'), 8), edge('east', end('J', 'stem'), end('E'), 10), edge('siding', end('J', 'siding'), end('S'), 2)],
    stock: [vehicle('LA', 'engine'), vehicle('A1'), vehicle('A2'), vehicle('LB', 'engine'), vehicle('B1'), vehicle('B2')]
  },
  initial: initial('passing-trains', [group('trainA', [member('A2'), member('A1'), member('LA')], 'west'), group('trainB', [member('LB', false), member('B1', false), member('B2', false)], 'east')]),
  goal: { type: 'all', goals: [
    { type: 'formation', segment: 'east', direction: 1, engine: 'LA', order: ['LA', 'A1', 'A2'] },
    { type: 'formation', segment: 'west', direction: -1, engine: 'LB', order: ['LB', 'B1', 'B2'] }
  ] }
};

const bridge = {
  id: 'low-bridge', source, title: 'Low Bridge',
  assumptions: ['Locomotive et wagons de longueur 1.', 'Arcs de longueur 5, tronçon sous le pont de longueur 1, voie principale de longueur 10 : cotes choisies.', 'Les emplacements d’arrivée sont les arcs opposés, sans indice précis ; la locomotive revient sur la voie principale.'],
  definition: {
    version: 1, id: 'low-bridge', unit: 'longueur d’un wagon',
    junctions: [turnout('J', 'stem', ['left', 'right']), link('U', 'left', 'bridge'), link('V', 'bridge', 'right'), buffer('E')],
    segments: [edge('main', end('J', 'stem'), end('E'), 10), edge('left', end('J', 'left'), end('U', 'left'), 5), edge('bridge', end('U', 'bridge'), end('V', 'bridge'), 1, { kinds: ['engine'] }), edge('right', end('V', 'right'), end('J', 'right'), 5)],
    stock: [vehicle('L', 'engine'), vehicle('X'), vehicle('Y')]
  },
  initial: initial('low-bridge', [group('locomotive', [member('L', false)], 'main'), group('blue', [member('X')], 'left'), group('red', [member('Y')], 'right')]),
  goal: { type: 'all', goals: [{ type: 'onSegment', vehicle: 'L', segment: 'main' }, { type: 'onSegment', vehicle: 'X', segment: 'right' }, { type: 'onSegment', vehicle: 'Y', segment: 'left' }] }
};

const triangle = {
  id: 'school-triangle', source, title: 'Primary School Puzzle · deuxième dessin',
  assumptions: ['Locomotive de longueur 2, wagons de longueur 1.', 'Tiroirs gauche/droit et garage du haut de longueurs 1, 3 et 4 ; base 6 et bras 3 : cotes choisies.', 'La restriction du tiroir gauche vient du second dessin ; les autres nombres ne sont pas fournis par Transum.', 'Exemple de représentation admissible, sans affirmation de solvabilité de ces cotes.'],
  definition: {
    version: 1, id: 'school-triangle', unit: 'longueur d’un wagon',
    junctions: [buffer('W'), buffer('E'), buffer('N'), turnout('A', 'west', ['base', 'left']), turnout('B', 'east', ['base', 'right']), turnout('C', 'north', ['left', 'right'])],
    segments: [edge('west', end('W'), end('A', 'west'), 1), edge('base', end('A', 'base'), end('B', 'base'), 6), edge('east', end('B', 'east'), end('E'), 3), edge('left', end('A', 'left'), end('C', 'left'), 3), edge('right', end('C', 'right'), end('B', 'right'), 3), edge('north', end('C', 'north'), end('N'), 4)],
    stock: [vehicle('L', 'engine', 2), vehicle('X'), vehicle('Y')]
  },
  initial: initial('school-triangle', [group('locomotive', [member('L')], 'base'), group('green', [member('X')], 'left'), group('magenta', [member('Y')], 'right')]),
  goal: { type: 'all', goals: [{ type: 'onSegment', vehicle: 'L', segment: 'base' }, { type: 'onSegment', vehicle: 'X', segment: 'right' }, { type: 'onSegment', vehicle: 'Y', segment: 'left' }] }
};

const inglenook = {
  id: 'inglenook', source, title: 'Inglenook Sidings',
  assumptions: ['Les garages 5–3–3 et les huit wagons viennent du texte et du schéma.', 'Tiroir de longueur 4 et liaison entre aiguillages de longueur 1 : hypothèses explicites, non cotées sur cette page.', 'Les wagons de chaque garage sont initialement attelés ; la sélection finale de cinq wagons est choisie pour cet exemple.', 'La rame finale peut chevaucher plusieurs tronçons : on ne lui impose pas de tenir entière dans le tiroir.'],
  definition: {
    version: 1, id: 'inglenook', unit: 'longueur d’un wagon',
    junctions: [buffer('H'), buffer('U'), buffer('M'), buffer('D'), turnout('J', 'head', ['upper', 'fan']), turnout('K', 'fan', ['middle', 'lower'])],
    segments: [edge('head', end('H'), end('J', 'head'), 4), edge('upper', end('J', 'upper'), end('U'), 5), edge('fan', end('J', 'fan'), end('K', 'fan'), 1), edge('middle', end('K', 'middle'), end('M'), 3), edge('lower', end('K', 'lower'), end('D'), 3)],
    stock: [vehicle('L', 'engine'), ...['R', 'Y', 'G', 'C', 'M', 'B', 'O', 'D'].map(id => vehicle(id))]
  },
  initial: initial('inglenook', [group('locomotive', [member('L', false)], 'head'), group('upperTrain', ['R', 'Y', 'G', 'C', 'M'].map(id => member(id)), 'upper'), group('middleTrain', ['B', 'O', 'D'].map(id => member(id)), 'middle')]),
  goal: { type: 'chain', engine: 'L', order: ['L', 'C', 'R', 'M', 'Y', 'G'] }
};

export const examples = [crossing, bridge, triangle, inglenook];
