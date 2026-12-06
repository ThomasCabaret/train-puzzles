import { buffer, turnout } from '../model/network.js';

function permutations(values) {
  if (!values.length) return [[]];
  return values.flatMap((value, i) => permutations(values.filter((_, j) => i !== j)).map(rest => [value, ...rest]));
}

function* coreGraphs(size, pairs, degrees, index = 0, edges = []) {
  if (index === pairs.length) {
    if (3 * size - edges.length > 8) return;
    const reached = new Set([0]);
    for (const vertex of reached) for (const [a, b] of edges) {
      if (vertex === a) reached.add(b);
      if (vertex === b) reached.add(a);
    }
    if (reached.size === size) yield edges;
    return;
  }
  yield* coreGraphs(size, pairs, degrees, index + 1, edges);
  const [a, b] = pairs[index];
  if (degrees[a] === 3 || degrees[b] === 3) return;
  degrees[a]++;
  degrees[b]++;
  yield* coreGraphs(size, pairs, degrees, index + 1, [...edges, [a, b]]);
  degrees[a]--;
  degrees[b]--;
}

const edgeKey = (a, b) => 5 * Math.min(a, b) + Math.max(a, b);
const compare = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

function* stemChoices(incident, count, stems = []) {
  if (stems.length === incident.length) {
    yield stems;
    return;
  }
  const ports = incident[stems.length];
  for (const stem of ports) {
    // At a given switch, any buffer can be designated as the stem.
    if (stem >= count && stem !== ports.find(rail => rail >= count)) continue;
    yield* stemChoices(incident, count, [...stems, stem]);
  }
}

export function planarSwitchFamilies() {
  const families = [];
  for (let size = 1; size <= 5; size++) {
    const vertices = Array.from({ length: size }, (_, i) => i);
    const pairs = vertices.flatMap(a => vertices.slice(a + 1).map(b => [a, b]));
    const mappings = permutations(vertices);
    for (const edges of coreGraphs(size, pairs, vertices.map(() => 0))) {
      const signature = edges.map(([a, b]) => edgeKey(a, b));
      const permuted = mappings.map(mapping => edges.map(([a, b]) => edgeKey(mapping[a], mapping[b])).sort((a, b) => a - b));
      if (permuted.some(values => compare(values, signature) < 0)) continue;
      const automorphisms = mappings.filter((_, i) => compare(permuted[i], signature) === 0);
      const incident = vertices.map(vertex => edges.flatMap(([a, b], i) => a === vertex || b === vertex ? [i] : []));
      const rails = [...edges];
      for (const vertex of vertices) while (incident[vertex].length < 3) {
        incident[vertex].push(rails.length);
        rails.push([vertex, size + rails.length]);
      }
      const trackMappings = automorphisms.map(mapping => rails.map(([a, b], i) => {
        if (b < size) return signature.indexOf(edgeKey(mapping[a], mapping[b]));
        return incident[mapping[a]][incident[a].indexOf(i)];
      }));
      const junctionName = vertex => vertex < size ? `J${vertex + 1}` : `B${vertex - size + 1}`;
      const ids = rails.map((_, i) => `v${i + 1}`);
      const tracks = rails.map(([a, b], i) => ({
        id: ids[i], from: { junction: junctionName(a), port: ids[i] },
        to: { junction: junctionName(b), port: b < size ? ids[i] : 'end' }, min: 1, max: 6
      }));
      for (const stems of stemChoices(incident, edges.length)) {
        const reflected = trackMappings.map((tracks, i) => {
          const result = [];
          for (const [vertex, image] of automorphisms[i].entries()) result[image] = tracks[stems[vertex]];
          return result;
        });
        if (reflected.some(values => compare(values, stems) < 0)) continue;
        const equivalent = trackMappings.filter((_, i) => compare(reflected[i], stems) === 0);
        const branches = incident.map((ports, vertex) => ports.filter(rail => rail !== stems[vertex]));
        const bufferPairs = branches.filter(([a, b]) => a >= edges.length && b >= edges.length);
        const junctions = [
          ...vertices.map(v => turnout(junctionName(v), ids[stems[v]], branches[v].map(i => ids[i]))),
          ...rails.slice(edges.length).map(([, b]) => buffer(junctionName(b)))
        ];
        families.push({
          name: `réseau-${size}-${families.length + 1}`, junctions, tracks,
          symmetric: lengths => bufferPairs.every(([a, b]) => lengths[a] <= lengths[b]) &&
            equivalent.every(mapping => {
              for (let i = 0; i < lengths.length; i++) {
                if (lengths[i] !== lengths[mapping[i]]) return lengths[i] < lengths[mapping[i]];
              }
              return true;
            })
        });
      }
    }
  }
  return families;
}

function* lengthsFor(family, remaining, lengths = []) {
  const index = lengths.length;
  if (index === family.tracks.length) {
    if (remaining === 0 && family.symmetric(lengths)) yield lengths;
    return;
  }
  const { min, max } = family.tracks[index];
  const tail = family.tracks.slice(index + 1);
  const lower = Math.max(min, remaining - tail.reduce((sum, rail) => sum + rail.max, 0));
  const upper = Math.min(max, remaining - tail.reduce((sum, rail) => sum + rail.min, 0));
  for (let length = lower; length <= upper; length++) {
    yield* lengthsFor(family, remaining - length, [...lengths, length]);
  }
}

export function* generalCases(families, maxUnits) {
  for (let units = 4; units <= maxUnits; units++) {
    // Interleave graph shapes within each size so early checkpoints cover the whole range of shapes.
    let active = families.map(family => ({ family, lengths: lengthsFor(family, units) }));
    while (active.length) {
      active = active.filter(entry => {
        entry.current = entry.lengths.next();
        return !entry.current.done;
      });
      for (const { family, current } of active) for (const wagons of [1, 2, 3]) for (const engine of [1, 2]) {
        if (units >= engine + wagons + 2) yield { family, lengths: current.value, units, wagons, engine };
      }
    }
  }
}

export function* casesWithBridges(families, maxUnits) {
  let index = 0;
  for (const test of generalCases(families, maxUnits)) {
    yield test;
    if (index++ % 5 || test.family.tracks.some(track => track.admits)) continue;
    const buffers = new Set(test.family.junctions.filter(j => j.kind === 'buffer').map(j => j.id));
    const short = test.family.tracks.filter((track, i) => test.lengths[i] <= 2);
    const internal = short.filter(track => !buffers.has(track.from.junction) && !buffers.has(track.to.junction));
    const eligible = internal.length ? internal : short;
    if (!eligible.length) continue;
    const bridge = eligible[Math.floor(index / 5) % eligible.length];
    const family = { ...test.family, name: `${test.family.name} / pont ${bridge.id}`,
      tracks: test.family.tracks.map(track => track === bridge ? { ...track, admits: { kinds: ['engine'] } } : track) };
    yield { ...test, family, originalFamily: test.family, bridge: bridge.id };
  }
}
