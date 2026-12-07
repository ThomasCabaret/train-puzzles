import { buffer, turnout } from './network.js';
import { group, member } from './examples.js';
import { consistPreviewSpecs } from './consist-preview-specs.js';

const specs = [
  {
    id: 'boucle-quatre-garages', title: 'La boucle aux quatre garages', difficulty: 6,
    objective: 'Rangez le wagon bleu et le wagon rouge sur leurs voies. Ramenez la locomotive sur sa voie de retour.',
    links: [[1, 2, 1], [1, 3, 1], [2, 4, 2], [3, 4, 3]],
    garages: [[1, 3], [2, 2], [3, 1], [4, 1]], stems: [5, 6, 7, 8],
    labels: ['Arc nord-est', 'Arc nord-ouest', 'Voie rouge', 'Retour locomotive', 'Garage nord', 'Garage est', 'Garage ouest', 'Garage bleu'],
    start: [[4, 1], [5, 2], [5, 1]], target: [4, 8, 3],
    allowedFinalEnds: ['J4']
  },
  {
    id: 'triangle-trois-tiroirs', title: 'Le triangle aux trois tiroirs', difficulty: 6,
    objective: 'Rangez le wagon bleu dans son garage. Sur la voie commune, placez le rouge puis le jaune en lisant du garage bleu vers le garage ouest. Amenez la locomotive sur sa voie de retour.',
    links: [[1, 2, 3], [1, 3, 3], [2, 3, 3]],
    garages: [[1, 1], [2, 2], [3, 2]], stems: [4, 5, 6],
    labels: ['Retour locomotive', 'Arc ouest', 'Voie rouge et jaune', 'Garage nord', 'Garage bleu', 'Garage ouest'],
    start: [[5, 1], [6, 1], [1, 1], [3, 1]], target: [1, 5, 3, 3],
    order: { segment: 3, vehicles: ['W2', 'W3'], direction: 1 },
    allowedFinalEnds: ['J2']
  },
  {
    id: 'losange-rebroussements', title: 'Railway to Hell', difficulty: 6,
    objective: 'Rangez chaque wagon dans le garage de sa couleur et garez la locomotive dans le garage nord.',
    portraitObjective: 'Rangez chaque wagon dans le garage de sa couleur et garez la locomotive dans le garage ouest.',
    links: [[1, 2, 1], [1, 3, 1], [2, 4, 1], [3, 4, 1]],
    garages: [[1, 3], [2, 1], [3, 2], [4, 4]], stems: [1, 6, 7, 8],
    labels: ['Liaison', 'Arc nord-ouest', 'Arc sud-est', 'Arc sud-ouest', 'Garage bleu', 'Garage jaune', 'Garage ouest', 'Garage rouge'],
    start: [[5, 2], [8, 3], [8, 1], [8, 2]], target: [7, 5, 8, 6],
    allowedFinalEnds: ['J1', 'J2']
  },
  {
    id: 'echange-sur-un-y', title: 'L’échange sur un Y', difficulty: 2,
    objective: 'Intervertissez les wagons rouge et jaune. Ramenez la locomotive et le wagon bleu sur leur voie de retour, dans leur ordre de départ.',
    links: [], garages: [[1, 3], [1, 3], [1, 4]], stems: [1],
    labels: ['Retour loco et bleu', 'Tiroir jaune', 'Tiroir rouge'],
    start: [[1, 2], [1, 1], [2, 2], [3, 3]], startTrain: ['W1', 'L'], target: [1, 1, 3, 2],
    order: { segment: 1, vehicles: ['L', 'W1'], direction: -1 },
    allowedFinalEnds: []
  },
  {
    id: 'echange-voie-centrale', title: 'L’échange par la voie centrale', difficulty: 4,
    objective: 'Intervertissez les wagons bleu et rouge. Ramenez le jaune dans son tiroir et la locomotive sur sa voie de départ.',
    links: [[1, 2, 3]], garages: [[1, 2], [1, 2], [2, 3], [2, 4]], stems: [2, 4],
    labels: ['Voie rouge', 'Tiroir bleu', 'Tiroir latéral', 'Tiroir jaune', 'Retour locomotive'],
    start: [[5, 3], [1, 1], [2, 1], [4, 2]], target: [5, 2, 1, 4],
    allowedFinalEnds: []
  },
  {
    id: 'fourche-cinq-tiroirs', title: 'La fourche à cinq tiroirs', difficulty: 5,
    objective: 'Placez les trois wagons dans leurs tiroirs de couleur. Laissez la locomotive sur la liaison indiquée.',
    links: [[1, 2, 1], [1, 3, 1]], garages: [[1, 2], [2, 2], [2, 3], [3, 3], [3, 3]], stems: [3, 4, 6],
    labels: ['Retour locomotive', 'Liaison', 'Tiroir jaune', 'Tiroir bleu', 'Tiroir rouge', 'Tiroir A', 'Tiroir B'],
    start: [[7, 2], [6, 1], [5, 1], [5, 2]], target: [1, 4, 5, 3],
    allowedFinalEnds: ['J1', 'J2']
  },
  {
    id: 'tri-entre-deux-boucles', title: 'Le tri entre deux boucles', difficulty: 5, engine: 2,
    objective: 'Répartissez les wagons sur les voies de leur couleur et ramenez la locomotive sur sa voie de départ.',
    links: [[1, 2, 2], [1, 3, 1], [1, 4, 1], [2, 3, 4], [2, 4, 1]],
    garages: [[3, 1], [4, 4]], stems: [2, 4, 6, 3],
    labels: ['Voie commune', 'Voie rouge', 'Arc du tiroir', 'Retour locomotive', 'Voie jaune', 'Tiroir court', 'Tiroir bleu'],
    start: [[4, 1], [7, 1], [7, 2], [7, 3]], target: [4, 7, 2, 5],
    allowedFinalEnds: ['J1', 'J2', 'J3', 'J4']
  }
];

const rail = index => `v${index}`;
const vehicle = index => index === 0 ? 'L' : `W${index}`;

function makePuzzle({ id, title, difficulty, objective, portraitObjective, links, garages, stems, labels, start, startTrain, target, order, allowedFinalEnds, bridge, engine = 1 }) {
  const definition = { id, version: 1, junctions: [], segments: [], stock: [] };
  for (const [index, [a, b, length]] of links.entries()) {
    const port = rail(index + 1);
    definition.segments.push({ id: port, from: { junction: `J${a}`, port }, to: { junction: `J${b}`, port }, length });
  }
  for (const [index, [at, length]] of garages.entries()) {
    const junction = `J${at}`, stop = `B${index + 1}`, port = rail(links.length + index + 1);
    definition.segments.push({ id: port, from: { junction, port }, to: { junction: stop, port: 'end' }, length });
  }
  if (bridge) definition.segments[bridge - 1].admits = { kinds: ['engine'] };
  for (const [index, value] of stems.entries()) {
    const junction = `J${index + 1}`, stem = rail(value);
    const branches = definition.segments.filter(segment =>
      segment.id !== stem && [segment.from.junction, segment.to.junction].includes(junction)).map(segment => segment.id);
    definition.junctions.push(turnout(junction, stem, branches));
    for (const [i, [at]] of garages.entries()) if (at === index + 1) definition.junctions.push(buffer(`B${i + 1}`));
  }
  definition.stock = start.map((_, i) => ({ id: vehicle(i), kind: i === 0 ? 'engine' : 'wagon', length: i === 0 ? engine : 1 }));
  const groups = start.flatMap(([segment], i) => {
    const stockId = vehicle(i);
    if (!startTrain?.includes(stockId)) return [group(stockId, [member(stockId)], rail(segment))];
    return stockId === startTrain[0] ? [group('L', startTrain.map(id => member(id)), rail(segment))] : [];
  });
  const placement = Object.fromEntries(start.map(([, offset], i) => [vehicle(i), offset]));
  if (startTrain) {
    const offset = placement[startTrain[0]];
    for (const id of startTrain) delete placement[id];
    placement.L = offset;
  }
  const tracks = {};
  for (const [segment] of start) {
    const parked = groups.filter(g => g.path[0].segment === rail(segment)).sort((a, b) => placement[a.id] - placement[b.id]);
    if (parked.length > 1) tracks[rail(segment)] = {
      order: parked.map(({ id }) => ({ group: id, step: 0 })),
      separation: parked.slice(1).map(({ id }, i) => {
        const previous = parked[i];
        const length = previous.members.reduce((units, { vehicle }) => units + (vehicle === 'L' ? engine : 1), 0);
        return placement[id] === placement[previous.id] + length ? 'touch' : 'gap';
      })
    };
  }
  const goals = target.flatMap((segment, i) => order?.vehicles.includes(vehicle(i)) ? [] :
    [{ type: 'onSegment', vehicle: vehicle(i), segment: rail(segment) }]);
  if (order) goals.push({ type: 'orderOnSegment', order: order.vehicles, segment: rail(order.segment), direction: order.direction });
  return {
    id, title, difficulty, objective, portraitObjective, definition, placement, allowedFinalEnds,
    labels: Object.fromEntries(labels.map((label, index) => [rail(index + 1), label])),
    initial: { puzzle: id, version: 1, groups, tracks },
    goal: { type: 'all', goals }
  };
}

export const generalPreviews = Object.fromEntries([...specs, ...consistPreviewSpecs].map(spec => [spec.id, makePuzzle(spec)]));
