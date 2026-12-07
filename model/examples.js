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
  clarification: 'https://www.transum.org/Software/SW/Starter_of_the_day/starter_January9.ASP',
  assumptions: ['Locomotive de longueur 1, wagon de longueur 2, garage de longueur 3 : métrique choisie pour garantir locomotive + wagon et exclure deux wagons, conformément à la précision de Transum.', 'Les grandes voies, non cotées par Transum, mesurent ici 12 et 16.', 'Une approche de longueur 2, distincte du garage utile de longueur 3, réserve les points tant qu’elle est occupée ; choix de raffinement pour le dégagement physique.', 'Attelages possibles aux deux extrémités ; rames initiales attelées ; compositions et orientations finales identiques au départ.', 'Choix de cette adaptation : attelage locomotive–locomotive permis ; un convoi motorisé peut transporter d’autres locomotives. Ces permissions ne sont pas explicitement attestées par Transum.'],
  definition: {
    version: 1, id: 'passing-trains', unit: 'unité choisie : locomotive 1, wagon 2',
    junctions: [buffer('W'), buffer('E'), buffer('S'), turnout('J', 'stem', ['main', 'siding']), link('C', 'lead', 'garage')],
    segments: [edge('west', end('W'), end('J', 'main'), 12), edge('east', end('J', 'stem'), end('E'), 16), { ...edge('lead', end('J', 'siding'), end('C', 'lead'), 2), reserves: [{ junction: 'J', ports: ['stem', 'siding'] }] }, edge('siding', end('C', 'garage'), end('S'), 3)],
    stock: [vehicle('LA', 'engine'), vehicle('A1', 'wagon', 2), vehicle('A2', 'wagon', 2), vehicle('LB', 'engine'), vehicle('B1', 'wagon', 2), vehicle('B2', 'wagon', 2)]
  },
  initial: initial('passing-trains', [group('trainA', [member('A2'), member('A1'), member('LA')], 'west'), group('trainB', [member('LB', false), member('B1', false), member('B2', false)], 'east')]),
  goal: { type: 'all', goals: [
    { type: 'formation', segment: 'east', direction: 1, engine: 'LA', order: ['LA', 'A1', 'A2'] },
    { type: 'formation', segment: 'west', direction: -1, engine: 'LB', order: ['LB', 'B1', 'B2'] }
  ] }
};

export const bridgeMainLength = 4;
const bridge = {
  id: 'low-bridge', source, title: 'Low Bridge',
  assumptions: ['Locomotive et wagons de longueur 1.', `Arcs de longueur 5, tronçon sous le pont de longueur 1, voie principale de longueur ${bridgeMainLength} : cotes choisies.`, 'Les emplacements d’arrivée sont les arcs opposés, sans indice précis ; la locomotive revient sur la voie principale.', 'Le tronc de l’aiguillage est l’arc gauche, d’après le schéma : passages principale–gauche et droite–gauche, jamais principale–droite.', 'Attelages aux deux bouts, poussée et traction attelées ; ces conventions de manœuvre sont explicites dans cette adaptation.'],
  definition: {
    version: 1, id: 'low-bridge', unit: 'longueur d’un wagon',
    junctions: [turnout('J', 'left', ['main', 'right']), link('U', 'left', 'bridge'), link('V', 'bridge', 'right'), buffer('E')],
    segments: [edge('main', end('J', 'main'), end('E'), bridgeMainLength), edge('left', end('J', 'left'), end('U', 'left'), 5), edge('bridge', end('U', 'bridge'), end('V', 'bridge'), 1, { kinds: ['engine'] }), edge('right', end('V', 'right'), end('J', 'right'), 5)],
    stock: [vehicle('L', 'engine'), vehicle('X'), vehicle('Y')]
  },
  initial: initial('low-bridge', [group('locomotive', [member('L', false)], 'main'), group('blue', [member('X')], 'left'), group('red', [member('Y')], 'right')]),
  goal: { type: 'all', goals: [{ type: 'onSegment', vehicle: 'L', segment: 'main' }, { type: 'onSegment', vehicle: 'X', segment: 'right' }, { type: 'onSegment', vehicle: 'Y', segment: 'left' }] }
};

const triangle = {
  id: 'school-triangle', source, title: 'Primary School Puzzle · deuxième dessin',
  assumptions: ['Locomotive de longueur 2, wagons de longueur 1.', 'Tiroirs gauche/droit et garage du haut de longueurs 1, 3 et 4 ; base 6 et bras 3 : cotes choisies.', 'La restriction du tiroir gauche vient du second dessin ; les autres nombres ne sont pas fournis par Transum.', 'Ces cotes sont résolues par le moteur logique et la solution est rejouée en test.', 'Attelages aux deux bouts, poussée et traction attelées ; dans la version jouable, la locomotive revient seule au repère de départ.'],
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

const schoolY = structuredClone(triangle);
schoolY.id = schoolY.definition.id = schoolY.initial.puzzle = 'school-y';
schoolY.title = 'Primary School Puzzle · premier dessin';
schoolY.assumptions = ['Premier dessin de Transum : garage supérieur limité à un wagon.', 'Locomotive 2, wagons 1 ; garage 1, tiroirs latéraux 5, base 6 et bras 3 : cotes choisies, non mesurées sur le dessin.', 'Les voies latérales du premier dessin ne sont pas bornées par la source ; une capacité de cinq unités est suffisante pour notre adaptation.', 'Attelages aux deux bouts, poussée et traction attelées ; les deux wagons échangent leurs bras et la locomotive revient à sa position de départ sur la base.'];
for (const segment of schoolY.definition.segments) {
  if (segment.id === 'north') segment.length = 1;
  if (['west', 'east'].includes(segment.id)) segment.length = 5;
}
export const examples = [crossing, bridge, triangle, inglenook, schoolY];
