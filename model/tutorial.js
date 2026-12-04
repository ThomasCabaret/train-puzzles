import { group, member } from './examples.js';
import { buffer, turnout } from './network.js';

const port = (junction, name = 'end') => ({ junction, port: name });
const id = 'tutorial';
const order = ['Y', 'X'];
export const tutorialPuzzle = {
  id, title: 'Tutoriel · Intervertir deux wagons',
  labels: { west: 'Tiroir gauche', east: 'Voie de droite', siding: 'Garage' },
  definition: {
    id, version: 1,
    junctions: [buffer('W'), buffer('E'), buffer('S'), turnout('J', 'stem', ['main', 'siding'])],
    segments: [
      { id: 'west', from: port('W'), to: port('J', 'main'), length: 4 },
      { id: 'east', from: port('J', 'stem'), to: port('E'), length: 4 },
      { id: 'siding', from: port('J', 'siding'), to: port('S'), length: 2 }
    ],
    stock: [
      { id: 'L', kind: 'engine', length: 1 },
      { id: 'X', kind: 'wagon', length: 1 },
      { id: 'Y', kind: 'wagon', length: 1 }
    ]
  },
  initial: { puzzle: id, version: 1, groups: [
    group('L', [member('L', false)], 'east'),
    group('wagons', ['X', 'Y'].map(vehicle => member(vehicle)), 'west')
  ] },
  placement: { L: 3, wagons: 0 },
  goal: { type: 'all', goals: [
    { type: 'all', goals: [{ type: 'orderOnSegment', segment: 'west', order }, { type: 'chain', order }] },
    { type: 'onSegment', vehicle: 'L', segment: 'east' }
  ] }
};

export const tutorialSolution = { maneuvers: 10, actions: [
  { type: 'move', vehicle: 'L', cells: [-3], direction: 1 },
  { type: 'split', group: 'X', at: 1 },
  { type: 'couple', a: { group: 'L', side: 'end' }, b: { group: 'Y', side: 'end' } },
  { type: 'move', vehicle: 'L', cells: [-6, -5], direction: -1 },
  { type: 'move', vehicle: 'L', cells: [9, 10], direction: 1 },
  { type: 'split', group: 'L', at: 1 },
  { type: 'move', vehicle: 'L', cells: [-5], direction: -1 },
  { type: 'move', vehicle: 'L', cells: [-2], direction: 1 },
  { type: 'couple', a: { group: 'L', side: 'end' }, b: { group: 'X', side: 'end' } },
  { type: 'move', vehicle: 'L', cells: [-6, -5], direction: -1 },
  { type: 'move', vehicle: 'L', cells: [-5, 9], direction: 1 },
  { type: 'couple', a: { group: 'L', side: 'end' }, b: { group: 'Y', side: 'end' } },
  { type: 'move', vehicle: 'L', cells: [-7, -6, -5], direction: -1 },
  { type: 'move', vehicle: 'L', cells: [-3, -2, -1], direction: 1 },
  { type: 'split', group: 'L', at: 1 },
  { type: 'move', vehicle: 'L', cells: [-8], direction: -1 }
] };

export function tutorialFinish(grid) {
  const { L, X, Y } = grid.stockIndex;
  return grid.state([
    grid.onTrack('east', 1, tutorialPuzzle.placement.L, [-L]),
    grid.onTrack('west', 1, tutorialPuzzle.placement.wagons, [Y, X])
  ]);
}
