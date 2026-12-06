import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { gridCatalog } from '../model/grid-catalog.js';
import { gridSolutions } from '../model/grid-solutions.js';
import { matchingRoutes } from '../model/network.js';
import { stableJSON } from '../model/canonical.js';
import { GridSession } from '../presentation/grid-session.js';
import { prepareGridSolution } from '../presentation/grid-solution.js';

const sides = ['from', 'to'];
const key = (track, side) => `${track}/${side}`;

function readPuzzle(id, puzzle) {
  const { model } = new GridSession(puzzle);
  const tracks = model.definition.segments;
  const { steps } = prepareGridSolution(id);
  const moves = steps.filter(s => s.type === 'move' && !s.parking).flatMap(({ choice }) => choice.legs.map(leg => {
    const members = leg.from.logical.groups.get(leg.action.group).members.map(m => m.vehicle);
    return { members: leg.action.direction === 1 ? members : members.toReversed(), walk: leg.action.walk };
  }));
  const endpoints = new Map(tracks.flatMap(track => sides.map(side => [key(track.id, side), track[side]])));
  return { id, title: puzzle.title, model, tracks, moves, endpoints, puzzle, stock: model.definition.stock };
}

function trackMappings(small, large, ignoreLength) {
  if (small.tracks.length > large.tracks.length) return [];
  const exact = small.tracks.length === large.tracks.length;
  const fits = (a, b) => (ignoreLength || a.length === b.length) &&
    stableJSON(a.admits ?? null) === stableJSON(b.admits ?? null) && (a.reserves?.length ?? 0) === (b.reserves?.length ?? 0);
  const candidates = small.tracks.map(a => ({ track: a, options: large.tracks.filter(b => fits(a, b)) }))
    .sort((a, b) => a.options.length - b.options.length);
  const pairs = new Map(), mapping = new Map(), used = new Set(), found = [];
  function extend(index) {
    if (index === candidates.length) {
      // Reservations must refer to the same turnout and the same two branches.
      for (const a of small.tracks) {
        const { target } = mapping.get(a.id);
        for (const reserve of a.reserves ?? []) {
          const ports = reserve.ports.map(port => [...pairs].find(([from]) => {
            const end = small.endpoints.get(from);
            return end.junction === reserve.junction && end.port === port;
          })?.[1]);
          if (ports.includes(undefined)) return;
          const ends = ports.map(port => large.endpoints.get(port));
          if (!target.reserves.some(item => ends.every(end => end.junction === item.junction && item.ports.includes(end.port)))) return;
        }
      }
      found.push(new Map(mapping));
      return;
    }
    const { track, options } = candidates[index];
    for (const target of options) if (!used.has(target.id)) for (const sign of [1, -1]) {
      const endpoints = sides.map((side, i) => [key(track.id, side), key(target.id, sides[sign === 1 ? i : 1 - i])]);
      const sameRelations = endpoints.every(([from, to]) => {
        const a = small.endpoints.get(from), b = large.endpoints.get(to);
        const kind = small.model.junctionById[a.junction].kind;
        if ((exact || kind !== 'buffer') && kind !== large.model.junctionById[b.junction].kind) return false;
        return [...pairs, ...endpoints].every(([left, right]) => {
          const aa = small.endpoints.get(left), bb = large.endpoints.get(right);
          if ((a.junction === aa.junction) !== (b.junction === bb.junction)) return false;
          if (a.junction !== aa.junction) return true;
          return Boolean(matchingRoutes(small.model, a, aa).length) === Boolean(matchingRoutes(large.model, b, bb).length);
        });
      });
      if (!sameRelations) continue;
      for (const [a, b] of endpoints) pairs.set(a, b);
      mapping.set(track.id, { target, sign });
      used.add(target.id);
      extend(index + 1);
      used.delete(target.id);
      mapping.delete(track.id);
      for (const [a] of endpoints) pairs.delete(a);
    }
  }
  extend(0);
  return found;
}

function* stockMappings(small, large, index = 0, pairs = new Map(), used = new Set()) {
  if (index === small.length) { yield new Map(pairs); return; }
  const a = small[index];
  for (const b of large) if (!used.has(b.id) && a.kind === b.kind && a.length === b.length && a.powered === b.powered &&
      stableJSON(a.front) === stableJSON(b.front) && stableJSON(a.rear) === stableJSON(b.rear)) {
    pairs.set(a.id, b.id);
    used.add(b.id);
    yield* stockMappings(small, large, index + 1, pairs, used);
    used.delete(b.id);
  }
}

const token = (move, vehicle, rail) => JSON.stringify([move.members.map(vehicle), move.walk.map(rail)]);
const literal = move => token(move, id => id, ({ segment, direction }) => [segment, direction]);

function alignment(left, right) {
  let lcs = new Uint16Array(right.length + 1), block = new Uint16Array(right.length + 1), longest = 0;
  for (const a of left) {
    let diagonal = 0, run = 0;
    for (let j = 1; j <= right.length; j++) {
      const above = lcs[j], previousRun = block[j];
      if (a === right[j - 1]) {
        lcs[j] = diagonal + 1;
        block[j] = run + 1;
        longest = Math.max(longest, block[j]);
      } else {
        lcs[j] = Math.max(lcs[j], lcs[j - 1]);
        block[j] = 0;
      }
      diagonal = above;
      run = previousRun;
    }
  }
  return { subsequence: lcs.at(-1), contiguous: longest };
}

const indexOf = (map, id) => {
  if (!map.has(id)) map.set(id, map.size);
  return map.get(id);
};

function motifs({ moves, model }) {
  const windows = Array.from({ length: 19 }, () => new Set());
  for (let start = 0; start < moves.length; start++) {
    const vehicles = new Map(), rails = new Map(), directions = new Map(), sequence = [];
    for (let end = start; end < Math.min(start + 18, moves.length); end++) {
      sequence.push(token(moves[end], id => [model.stockById[id].kind, indexOf(vehicles, id)], ({ segment, direction }) => {
        if (!directions.has(segment)) directions.set(segment, direction);
        return [indexOf(rails, segment), direction * directions.get(segment)];
      }));
      windows[sequence.length].add(sequence.join('|'));
    }
  }
  return windows;
}

function compare(a, b) {
  let geometry, trace;
  for (const [small, large] of [[a, b], [b, a]]) {
    const mapped = trackMappings(small, large, true);
    if (!mapped.length) continue;
    const equalSize = small.tracks.length === large.tracks.length;
    const sameLength = map => small.tracks.every(t => map.get(t.id).target.length === t.length);
    geometry ??= { contained: small.id, containing: large.id, kind: equalSize ? 'same-topology' : 'subnetwork',
      equalLengths: mapped.some(sameLength), embeddings: mapped.length };
    const right = large.moves.map(literal);
    for (const map of mapped) for (const stock of stockMappings(small.stock, large.stock)) {
      const left = small.moves.map(move => token(move, id => stock.get(id), ({ segment, direction }) => {
        const { target, sign } = map.get(segment);
        return [target.id, direction * sign];
      }));
      const result = alignment(left, right);
      if (trace && (result.contiguous < trace.contiguous ||
          (result.contiguous === trace.contiguous && result.subsequence <= trace.subsequence))) continue;
      trace = { ...result, contained: small.id, containing: large.id,
        coversShortReplay: result.contiguous === small.moves.length && small.moves.length <= large.moves.length,
        tracks: Object.fromEntries([...map].map(([id, { target, sign }]) => [id, [target.id, sign]])),
        stock: Object.fromEntries(stock) };
    }
  }
  const longestMotif = a.motifs.findLastIndex((windows, i) => [...windows].some(window => b.motifs[i].has(window)));
  return { puzzles: [a.id, b.id], titles: [a.title, b.title], moves: [a.moves.length, b.moves.length],
    geometry: geometry ?? null, trace: trace ?? null, longestMotif };
}

const output = resolve(process.argv[2] ?? 'artifacts/puzzle-similarity');
await mkdir(output, { recursive: true });
const source = Object.entries(gridCatalog);
const revision = createHash('sha256').update(await readFile(new URL(import.meta.url)))
  .update(stableJSON(source.map(([id, p]) => [id, p.definition, p.initial, p.placement, p.goal, gridSolutions[id]]))).digest('hex').slice(0, 12);
const planned = source.length * (source.length - 1) / 2;
const path = join(output, 'progress.json');
const checkpoint = await readFile(path, 'utf8').then(JSON.parse, error => {
  if (error.code !== 'ENOENT') throw error;
  return { revision, planned, comparisons: [] };
});
if (checkpoint.revision !== revision) throw Error('Catalogue modifié. Utilisez un autre dossier ou archivez le point de reprise.');

async function save(stage) {
  const completed = checkpoint.comparisons.length;
  const compareTraces = (a, b) => Number(b.trace?.coversShortReplay ?? false) - Number(a.trace?.coversShortReplay ?? false) ||
    (b.trace?.contiguous ?? 0) - (a.trace?.contiguous ?? 0) || b.longestMotif - a.longestMotif;
  Object.assign(checkpoint, { stage, pid: process.pid, updated: new Date().toISOString(), completed,
    percent: Number((100 * completed / planned).toFixed(2)),
    similar: checkpoint.comparisons.filter(item => item.geometry || item.longestMotif >= 4).sort(compareTraces).slice(0, 30) });
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(checkpoint, null, 2));
  await rename(temp, path);
}

if (checkpoint.stage !== 'finished') {
  await save('reading');
  const puzzles = source.map(([id, puzzle]) => readPuzzle(id, puzzle)).map(p => ({ ...p, motifs: motifs(p) }));
  let index = 0;
  for (const [i, a] of puzzles.entries()) for (const b of puzzles.slice(i + 1)) {
    if (index++ < checkpoint.comparisons.length) continue;
    checkpoint.comparisons.push(compare(a, b));
    if (index % 12 === 0) await save('search');
  }
  await save('finished');
}
console.log(`${checkpoint.completed}/${planned} · ${path}`);
