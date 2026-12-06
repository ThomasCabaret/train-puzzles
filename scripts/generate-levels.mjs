import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buffer, compileNetwork, link, turnout } from '../model/network.js';
import { graduationGrid } from '../model/grid.js';
import { compileGridGoal } from '../model/grid-goal.js';
import { shortestGridRoute } from '../model/grid-search.js';
import { shortestConsistRoute } from './consist-search.mjs';
import { GridSession, projectGrid } from '../presentation/grid-session.js';
import { planarSwitchFamilies } from './general-level-topologies.mjs';
import { runGeneralCampaign } from './general-level-campaign.mjs';

const options = { cases: 2460, units: 12, states: 40000, goals: 20, verify: 12, jobs: 1, profile: 'compact', metric: 'maneuvers', out: 'artifacts/level-search', cxx: 'g++' };
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const key = args[i].slice(2), value = args[i + 1];
  if (!args[i].startsWith('--') || !Object.hasOwn(options, key) || !value) throw Error(`Option invalide ${args[i]}`);
  options[key] = typeof options[key] === 'number' ? Number(value) : value;
}
for (const key of ['cases', 'units', 'states', 'goals', 'verify', 'jobs']) {
  if (!Number.isSafeInteger(options[key]) || options[key] < (key === 'verify' ? 0 : 1)) throw Error(`Valeur invalide pour --${key}.`);
}
if (options.units > 24) throw Error('La recherche native prend en charge au plus 24 unités.');
if (!['compact', 'extended', 'general'].includes(options.profile)) throw Error('Profil de recherche inconnu.');
if (!['maneuvers', 'consists'].includes(options.metric)) throw Error('Métrique de recherche inconnue.');
const consists = options.metric === 'consists';
if (consists && options.profile !== 'general') throw Error('La métrique par convoi utilise le profil général.');

const ends = (junction, port = 'end') => ({ junction, port });
const track = (id, from, to, min, max, admits) => ({ id, from, to, min, max, ...(admits && { admits }) });
const limits = { kinds: ['engine'] };
const families = [
  {
    name: 'Y', junctions: [turnout('J', 'stem', ['left', 'right']), ...['S', 'L', 'R'].map(buffer)],
    tracks: [
      track('stem', ends('J', 'stem'), ends('S'), 2, 6),
      track('left', ends('J', 'left'), ends('L'), 1, 5),
      track('right', ends('J', 'right'), ends('R'), 1, 5)
    ],
    symmetric: ([, left, right]) => left <= right
  },
  {
    name: 'double-Y', junctions: [turnout('J', 'middle', ['a', 'b']), turnout('K', 'middle', ['c', 'd']), ...['A', 'B', 'C', 'D'].map(buffer)],
    tracks: [
      track('middle', ends('J', 'middle'), ends('K', 'middle'), 1, 4),
      track('a', ends('J', 'a'), ends('A'), 1, 4), track('b', ends('J', 'b'), ends('B'), 1, 4),
      track('c', ends('K', 'c'), ends('C'), 1, 4), track('d', ends('K', 'd'), ends('D'), 1, 4)
    ],
    symmetric: ([, a, b, c, d]) => a <= b && c <= d && (a < c || (a === c && b <= d))
  },
  {
    name: 'tiroirs-décalés', junctions: [turnout('J', 'a', ['b', 'middle']), turnout('K', 'c', ['d', 'middle']), ...['A', 'B', 'C', 'D'].map(buffer)],
    tracks: [
      track('middle', ends('J', 'middle'), ends('K', 'middle'), 1, 4),
      track('a', ends('J', 'a'), ends('A'), 1, 4), track('b', ends('J', 'b'), ends('B'), 1, 4),
      track('c', ends('K', 'c'), ends('C'), 1, 4), track('d', ends('K', 'd'), ends('D'), 1, 4)
    ],
    symmetric: ([, a, b, c, d]) => a < c || (a === c && b <= d)
  },
  {
    name: 'évitement', junctions: [turnout('J', 'left', ['upper', 'lower']), turnout('K', 'right', ['upper', 'lower']), buffer('L'), buffer('R')],
    tracks: [
      track('left', ends('J', 'left'), ends('L'), 1, 4), track('right', ends('K', 'right'), ends('R'), 1, 4),
      track('upper', ends('J', 'upper'), ends('K', 'upper'), 1, 5),
      track('lower', ends('J', 'lower'), ends('K', 'lower'), 1, 5)
    ],
    symmetric: ([left, right, upper, lower]) => left <= right && upper <= lower
  },
  {
    name: 'boucle-filtrée', junctions: [turnout('J', 'left', ['base', 'right']), link('U', 'left', 'bridge'), link('V', 'bridge', 'right'), buffer('B')],
    tracks: [
      track('base', ends('J', 'base'), ends('B'), 2, 5),
      track('left', ends('J', 'left'), ends('U', 'left'), 2, 5),
      track('bridge', ends('U', 'bridge'), ends('V', 'bridge'), 1, 2, limits),
      track('right', ends('V', 'right'), ends('J', 'right'), 2, 5)
    ],
    symmetric: () => true
  }
];

if (options.profile !== 'compact') {
  // A tree of three turnouts, with two choices for the middle turnout's stem.
  const tree = (name, stem, branches, symmetric) => ({
    name,
    junctions: [
      turnout('J', 'a', ['b', 'west']), turnout('K', stem, branches), turnout('M', 'e', ['d', 'east']),
      ...['A', 'B', 'C', 'D', 'E'].map(buffer)
    ],
    tracks: [
      track('west', ends('J', 'west'), ends('K', 'west'), 1, 4),
      track('east', ends('K', 'east'), ends('M', 'east'), 1, 4),
      track('a', ends('J', 'a'), ends('A'), 1, 4), track('b', ends('J', 'b'), ends('B'), 1, 4),
      track('c', ends('K', 'c'), ends('C'), 1, 4),
      track('d', ends('M', 'd'), ends('D'), 1, 4), track('e', ends('M', 'e'), ends('E'), 1, 4)
    ],
    symmetric
  });
  const triangle = (name, stem, branches, symmetric) => ({
    name,
    junctions: [
      turnout('J', stem, branches), turnout('K', 'b', ['jk', 'km']), turnout('M', 'c', ['km', 'mj']),
      ...['A', 'B', 'C'].map(buffer)
    ],
    tracks: [
      track('jk', ends('J', 'jk'), ends('K', 'jk'), 1, 4),
      track('km', ends('K', 'km'), ends('M', 'km'), 1, 4),
      track('mj', ends('M', 'mj'), ends('J', 'mj'), 1, 4),
      track('a', ends('J', 'a'), ends('A'), 1, 4), track('b', ends('K', 'b'), ends('B'), 1, 4),
      track('c', ends('M', 'c'), ends('C'), 1, 4)
    ],
    symmetric
  });
  families.push(
    tree('tiroirs-en-chaîne', 'west', ['east', 'c'], () => true),
    tree('tiroirs-en-étoile', 'c', ['west', 'east'], ([west, east, a, b, , d, e]) =>
      west < east || (west === east && (a < e || (a === e && b <= d)))),
    triangle('triangle-à-tiroirs', 'a', ['jk', 'mj'], ([jk, km, mj]) => jk <= km && km <= mj),
    triangle('triangle-à-rebroussement', 'jk', ['a', 'mj'], () => true),
    {
      name: 'double-évitement',
      junctions: [
        turnout('J', 'left', ['upper1', 'lower1']), turnout('K', 'middle', ['upper1', 'lower1']),
        turnout('M', 'middle', ['upper2', 'lower2']), turnout('N', 'right', ['upper2', 'lower2']),
        buffer('L'), buffer('R')
      ],
      tracks: [
        track('left', ends('J', 'left'), ends('L'), 1, 4), track('right', ends('N', 'right'), ends('R'), 1, 4),
        track('upper1', ends('J', 'upper1'), ends('K', 'upper1'), 1, 5),
        track('lower1', ends('J', 'lower1'), ends('K', 'lower1'), 1, 5),
        track('upper2', ends('M', 'upper2'), ends('N', 'upper2'), 1, 5),
        track('lower2', ends('M', 'lower2'), ends('N', 'lower2'), 1, 5),
        track('middle', ends('K', 'middle'), ends('M', 'middle'), 1, 4)
      ],
      symmetric: ([left, right, u1, l1, u2, l2]) => u1 <= l1 && u2 <= l2 &&
        (left < right || (left === right && (u1 < u2 || (u1 === u2 && l1 <= l2))))
    }
  );
}

function* dimensions(family, values = [], total = 0) {
  const segment = family.tracks[values.length];
  if (!segment) {
    if (family.symmetric(values)) yield { lengths: values, units: total };
    return;
  }
  for (let length = segment.min; length <= segment.max && total + length <= options.units; length++) {
    yield* dimensions(family, [...values, length], total + length);
  }
}

const cases = [];
for (const family of families) for (const { lengths, units } of dimensions(family)) {
  for (const wagons of [2, 3]) for (const engine of [1, 2]) {
    if (units < engine + wagons + 2) continue;
    cases.push({ family, lengths, units, wagons, engine });
  }
}
cases.sort((a, b) => a.units - b.units || a.wagons - b.wagons ||
  families.indexOf(a.family) - families.indexOf(b.family) || a.engine - b.engine);

function definition(test) {
  const { family, lengths, engine, wagons } = test;
  return {
    id: `generation-${families.indexOf(test.originalFamily ?? family) + 1}-${lengths.join('-')}-${engine}-${wagons}${test.bridge ? `-pont-${test.bridge}` : ''}`, version: 1,
    junctions: family.junctions,
    segments: family.tracks.map(({ min, max, ...segment }, i) => ({ ...segment, length: lengths[i] })),
    stock: [{ id: 'L', kind: 'engine', length: engine }, ...Array.from({ length: wagons },
      (_, i) => ({ id: `W${i + 1}`, kind: 'wagon', length: 1 }))]
  };
}
function nativeInput(grid, test) {
  const cells = grid.cells.slice(1).map((cell, index) => {
    const id = index + 1;
    return [
      grid.model.definition.segments.findIndex(s => s.id === cell.segment),
      Number(cell.admits[1]) + 2 * Number(cell.admits[2]), cell.reserves,
      grid.turnoutAt.get(id) || 0, grid.turnoutAt.get(-id) || 0
    ].join(' ');
  });
  const edges = [...grid.exits].flatMap(([source, neighbors]) => neighbors.map(({ cell, reservation }) => `${source} ${cell} ${reservation}`));
  return [[cells.length, test.family.tracks.length, test.engine, test.wagons, options.states, options.goals].join(' '),
    ...cells, edges.length, ...edges].join('\n');
}
function command(program, args, input) {
  const run = spawnSync(program, args, { input, encoding: 'utf8', windowsHide: true });
  if (run.error) throw run.error;
  if (run.status !== 0) throw Error(run.stderr || `${program} a échoué.`);
  return run.stdout;
}
function searchBatch(program, inputs) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, consists ? ['--consists'] : [], { windowsHide: true });
    let output = '', errors = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
    child.on('error', reject);
    child.stdin.on('error', reject);
    child.on('close', code => {
      if (code !== 0) reject(Error(errors || `Le solveur a échoué (${code}).`));
      else resolve(output.trim().split('\n'));
    });
    child.stdin.end(inputs.join('\n') + '\n');
  });
}
function decode(grid, layout) {
  return layout.map((path, i) => {
    const locations = path.map(code => grid.cells[Math.abs(code)]);
    return { vehicle: grid.stock[i + 1].id, segment: locations[0].segment,
      start: Math.min(...locations.map(cell => cell.offset)) };
  });
}
function rank(a, b) {
  return Number(b.full) - Number(a.full) || b.moves / b.units - a.moves / a.units || b.moves - a.moves;
}
function decorate(native, grid, test) {
  const segments = grid.model.definition.segments;
  const decodeMask = mask => segments.filter((_, i) => mask & (1 << i)).map(s => s.id);
  const start = decode(grid, native.start), finish = decode(grid, native.finish);
  const goal = native.goal.map((index, i) => ({ type: 'onSegment', vehicle: grid.stock[i + 1].id, segment: segments[index].id }));
  const required = decodeMask(native.required), used = decodeMask(native.used);
  const occupied = new Set([...start, ...goal].map(v => v.segment));
  const bridge = segments.find(s => s.admits?.kinds?.length === 1 && s.admits.kinds[0] === 'engine')?.id;
  return { moves: native.moves, family: test.family.name, units: test.units, lengths: test.lengths,
    engine: test.engine, wagons: test.wagons, start, finish, goal, goalSize: native.goalSize, required, used,
    ...(bridge ? { bridge } : {}), temporary: required.filter(segment => !occupied.has(segment)), full: required.length === segments.length };
}

function verify(candidate, definition) {
  const { start, goal } = candidate;
  const startGrid = graduationGrid(compileNetwork(definition));
  const initial = startGrid.state(start.map(v => startGrid.onTrack(v.segment, 1, v.start, [startGrid.stockIndex[v.vehicle]])));
  const { logical, placement } = projectGrid(startGrid, initial);
  const puzzle = { id: definition.id, definition, initial: logical.state, placement, goal: { type: 'all', goals: goal } };
  const session = new GridSession(puzzle), { grid } = session;
  const result = consists ? shortestConsistRoute(grid, session.initial, session.goal.matches, { limit: 250000 }) :
    shortestGridRoute(grid, session.initial, session.goal.matches, { limit: 150000 });
  if (result.status !== 'solved') return { status: result.status, expanded: result.expanded };
  const actions = result.steps.map(turn => {
    if (turn.type) {
      const action = session.actionFor(turn);
      session.toggle(action);
      return action;
    }
    session.commit(session.choice([turn], 'L'));
    return { type: 'move', vehicle: 'L', cells: turn.moved.cells, direction: turn.direction };
  });
  const used = new Set(result.steps.flatMap(turn => (turn.walk || []).map(code => grid.cells[Math.abs(code)].segment)));
  const withoutTemporary = candidate.temporary.map(segment => {
    const avoids = turn => turn.walk.every(code => grid.cells[Math.abs(code)].segment !== segment);
    const restricted = { ...grid,
      *moves(...args) { for (const turn of grid.moves(...args)) if (avoids(turn)) yield turn; },
      *maneuvers(state) { for (const turn of grid.maneuvers(state)) if (avoids(turn)) yield turn; }
    };
    const result = consists ? shortestConsistRoute(grid, session.initial, session.goal.matches, { allows: avoids, limit: 250000 }) :
      shortestGridRoute(restricted, session.initial, compileGridGoal(restricted, puzzle.goal).matches, { limit: 150000 });
    return { segment, status: result.status, moves: result.moves ?? result.maneuvers, expanded: result.expanded };
  });
  const moves = result.moves ?? result.maneuvers;
  return { status: session.solved && moves === candidate.moves && candidate.required.every(s => used.has(s)) ? 'verified' : 'mismatch',
    moves, maneuvers: session.count, expanded: result.expanded, used: [...used], withoutTemporary, initial: puzzle.initial, placement, actions };
}

const root = resolve(options.out), checkpoints = join(root, 'cases');
await mkdir(options.profile === 'general' ? root : checkpoints, { recursive: true });
const nativeSource = fileURLToPath(new URL('./search-levels.cpp', import.meta.url));
const digest = createHash('sha256').update('native-grid-v1');
for (const url of [new URL('./search-levels.cpp', import.meta.url), new URL('../model/grid.js', import.meta.url), new URL('../model/network.js', import.meta.url)]) {
  digest.update(await readFile(url));
}
const revision = digest.digest('hex').slice(0, 12);
const binary = join(root, `search-levels-${revision}${process.platform === 'win32' ? '.exe' : ''}`);
try { await access(binary); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  const staging = join(root, `search-levels-build-${process.pid}${process.platform === 'win32' ? '.exe' : ''}`);
  command(options.cxx, ['-std=c++20', '-O3', nativeSource, '-o', staging]);
  await rename(staging, binary);
}
async function save(path, data) {
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(data, null, 2) + '\n');
  await rename(temp, path);
}
async function load(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
if (options.profile === 'general') {
  const specialFamilies = families.filter(family => ['évitement', 'double-évitement', 'boucle-filtrée'].includes(family.name));
  families.splice(0, families.length, ...planarSwitchFamilies(), ...specialFamilies);
  const campaignHash = createHash('sha256').update(revision);
  for (const path of ['./general-level-topologies.mjs', './general-level-campaign.mjs', './generate-levels.mjs', './consist-search.mjs']) {
    campaignHash.update(await readFile(new URL(path, import.meta.url)));
  }
  await runGeneralCampaign({
    options, families, revision: campaignHash.digest('hex').slice(0, 12), verify,
    load: filename => load(join(root, filename)),
    save: (filename, data) => save(join(root, filename), data),
    async explore(tests) {
      const definitions = tests.map(definition);
      const grids = definitions.map(def => graduationGrid(compileNetwork(def)));
      const output = await searchBatch(binary, grids.map((grid, i) => nativeInput(grid, tests[i])));
      if (output.length !== tests.length) throw Error('Nombre inattendu de résultats du solveur.');
      return output.map((line, i) => {
        const test = tests[i], native = JSON.parse(line);
        const allTracks = (1 << test.family.tracks.length) - 1;
        const best = native.candidates.find(item => item.required === allTracks) || native.candidates[0];
        const annotate = item => item && { ...decorate(item, grids[i], test), definition: definitions[i], states: native.states };
        const candidate = annotate(best);
        const bridgeIndex = grids[i].model.definition.segments.findIndex(s => s.admits?.kinds?.includes('engine'));
        const bridgeCandidate = consists && bridgeIndex >= 0 ? annotate(native.candidates.find(item => item.required & (1 << bridgeIndex))) : undefined;
        return { test, native, candidate, recordCandidate: consists ? annotate(native.candidates[0]) : undefined, bridgeCandidate };
      });
    }
  });
} else await runLegacyCampaign();

async function runLegacyCampaign() {
  const records = [];
  const shortlist = (compare = rank) => records.flatMap(record => record.candidates.slice().sort(compare).slice(0, 1)
    .map(candidate => ({ ...candidate, definition: record.definition, states: record.states }))).sort(compare);
  const planned = cases.slice(0, options.cases);
  let resumed = 0;
  const started = performance.now();
  async function exploreBatch(tests) {
    const entries = await Promise.all(tests.map(async test => {
      const def = definition(test);
      const topology = createHash('sha256').update(JSON.stringify(def)).digest('hex').slice(0, 8);
      const path = join(checkpoints, `${def.id}-${topology}-${revision}-${options.states}-${options.goals}.json`);
      const record = await load(path);
      return { test, def, path, record };
    }));
    const pending = entries.filter(entry => !entry.record);
    resumed += entries.length - pending.length;
    if (pending.length) {
      const grids = pending.map(({ def }) => graduationGrid(compileNetwork(def)));
      const output = await searchBatch(binary, grids.map((grid, i) => nativeInput(grid, pending[i].test)));
      if (output.length !== pending.length) throw Error('Nombre inattendu de résultats du solveur.');
      await Promise.all(pending.map(async (entry, i) => {
        const { test, def, path } = entry;
        const native = JSON.parse(output[i]);
        entry.record = { ...native, definition: def, family: test.family.name, lengths: test.lengths, units: test.units,
          candidates: native.candidates.map(c => decorate(c, grids[i], test)).sort(rank) };
        await save(path, entry.record);
      }));
    }
    return entries.map(entry => entry.record);
  }
  const batchSize = 24;
  for (let offset = 0; offset < planned.length; offset += batchSize * options.jobs) {
    const batchJobs = [];
    for (let job = 0; job < options.jobs && offset + job * batchSize < planned.length; job++) {
      const start = offset + job * batchSize;
      batchJobs.push(exploreBatch(planned.slice(start, start + batchSize)));
    }
    for (const batch of await Promise.all(batchJobs)) records.push(...batch);
    const best = shortlist();
    const maximum = records.reduce((highest, r) => Math.max(highest, ...r.candidates.map(c => c.moves)), 0);
    console.log(`${records.length}/${planned.length} réseaux · ${best.length} avec candidats · maximum ${maximum} manœuvres`);
    await save(join(root, 'progress.json'), { planned: planned.length, completed: records.length, resumed, candidates: best.slice(0, 30) });
  }
  const ranked = shortlist();
  const longest = shortlist((a, b) => b.moves - a.moves || rank(a, b));
  const toVerify = new Map();
  for (const candidate of [longest[0], ...ranked.slice(0, 6),
    ...families.map(family => ranked.find(item => item.family === family.name)), ...ranked]) {
    if (!candidate || toVerify.size >= options.verify) continue;
    const key = JSON.stringify([candidate.definition.id, candidate.start, candidate.goal]);
    toVerify.set(key, candidate);
  }
  const verified = [];
  for (const candidate of toVerify.values()) {
    let check;
    try { check = verify(candidate, candidate.definition); }
    catch (error) { check = { status: 'invalid', error: error.message }; }
    verified.push({ ...candidate, check });
    console.log(`${check.status} · ${candidate.family} ${candidate.lengths.join('/')} · ${candidate.moves} manœuvres`);
    await save(join(root, 'verified.json'), verified);
  }
  const result = {
    options, revision, tested: records.length, resumed, limited: records.filter(r => r.status === 'limit').length,
    searchedGoals: records.reduce((sum, r) => sum + r.goals, 0), states: records.reduce((sum, r) => sum + r.states, 0),
    edges: records.reduce((sum, r) => sum + r.edges, 0), seconds: Math.round((performance.now() - started) / 100) / 10,
    withCandidates: ranked.length, ranked: ranked.slice(0, 50), longest: longest.slice(0, 10), verified
  };
  await save(join(root, 'campaign.json'), result);
  console.log(`Rapport ${join(root, 'campaign.json')}`);
}
