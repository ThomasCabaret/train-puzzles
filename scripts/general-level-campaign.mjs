import { casesWithBridges, generalCases } from './general-level-topologies.mjs';

const better = (a, b) => Number(b.full) - Number(a.full) || b.moves - a.moves;

function median(histogram, count) {
  const middle = Math.floor((count - 1) / 2);
  let total = 0;
  for (const [moves, entries] of Object.entries(histogram)) {
    total += entries;
    if (total > middle) return Number(moves);
  }
}

function compareOutliers(a, b) {
  return Number(b.full) - Number(a.full) || b.score - a.score ||
    b.moves - a.moves || a.units - b.units;
}

function shortlist(buckets) {
  const ranked = Object.values(buckets).flatMap(({ histogram, samples, best }) => {
    if (!samples) return [];
    const typical = median(histogram, samples);
    return best.map(candidate => {
      const ratio = candidate.moves / typical;
      const score = 1 + (ratio - 1) * Math.min(1, samples / 30);
      return { ...candidate, typical, samples, ratio: Number(ratio.toFixed(2)), score };
    });
  }).sort(compareOutliers);
  const counts = new Map();
  return ranked.filter(({ family }) => {
    const count = counts.get(family) || 0;
    counts.set(family, count + 1);
    return count < 3;
  }).slice(0, 30);
}

export async function runGeneralCampaign({ options, families, revision, load, save, explore, verify }) {
  const { cases, units, states, goals, verify: verifyCount, metric } = options;
  const consists = metric === 'consists';
  const measure = consists ? 'déplacements de convoi' : 'manœuvres';
  const config = { cases, units, states, goals, verify: verifyCount, revision, metric };
  const existing = await load('progress.json');
  if (existing && JSON.stringify(existing.config) !== JSON.stringify(config)) {
    throw Error('Paramètres différents du point de reprise. Utilisez un autre dossier de sortie.');
  }
  const checkpoint = existing || {
    config, completed: 0, seconds: 0, limited: 0, withCandidates: 0, maxMoves: 0,
    searchedGoals: 0, states: 0, edges: 0, buckets: {}, verified: [],
    ...(consists ? { bridgeCases: 0, recordsByWagons: {}, bridgeRecordsByWagons: {} } : {})
  };
  if (checkpoint.stage === 'finished') {
    console.log(`Campagne déjà terminée (${checkpoint.completed.toLocaleString('fr-FR')} cas).`);
    return;
  }

  const heldSeconds = checkpoint.seconds, started = performance.now(), resumed = checkpoint.completed;
  const queue = (consists ? casesWithBridges : generalCases)(families, units);
  for (let i = 0; i < resumed; i++) {
    if (queue.next().done) throw Error('Point de reprise au-delà du dernier cas disponible.');
  }
  let sampleTime = started, sampleCount = resumed, rate = null;
  async function publish(stage) {
    const now = performance.now();
    const period = (now - sampleTime) / 1000;
    if (period >= 15) {
      rate = (checkpoint.completed - sampleCount) / period;
      sampleTime = now;
      sampleCount = checkpoint.completed;
    }
    Object.assign(checkpoint, {
      stage, pid: process.pid, updated: new Date().toISOString(), planned: cases, resumed,
      seconds: heldSeconds + (now - started) / 1000,
      percent: Number((100 * checkpoint.completed / cases).toFixed(2)),
      casesPerSecond: rate, estimatedRemainingSeconds: rate > 0 ? Math.ceil((cases - checkpoint.completed) / rate) : null,
      candidates: shortlist(checkpoint.buckets)
    });
    await save('progress.json', checkpoint);
  }

  function record({ test, native, candidate, recordCandidate, bridgeCandidate }) {
    checkpoint.completed++;
    checkpoint.limited += Number(native.status === 'limit');
    checkpoint.searchedGoals += native.goals;
    checkpoint.states += native.states;
    checkpoint.edges += native.edges;
    if (consists) {
      checkpoint.bridgeCases += Number(test.family.tracks.some(track => track.admits));
      const key = test.wagons;
      const update = (table, entry) => {
        if (entry && (!table[key] || entry.moves > table[key].moves)) table[key] = entry;
      };
      update(checkpoint.recordsByWagons, recordCandidate);
      update(checkpoint.bridgeRecordsByWagons, bridgeCandidate);
    }
    if (!candidate) return;
    checkpoint.withCandidates++;
    const key = `L1/W${test.wagons}/V${test.family.tracks.length}/U${test.units}`;
    const bucket = checkpoint.buckets[key] ??= { samples: 0, histogram: {}, best: [] };
    const moves = Math.max(...native.candidates.map(item => item.moves));
    bucket.samples++;
    bucket.histogram[moves] = (bucket.histogram[moves] || 0) + 1;
    checkpoint.maxMoves = Math.max(checkpoint.maxMoves, moves);
    bucket.best.push(candidate);
    bucket.best.sort(better);
    if (bucket.best.length > 4) bucket.best.pop();
  }

  await publish('search');
  console.log(`${families.length} familles · ${cases} cas · reprise à ${resumed}`);
  const batchSize = 48;
  let lastLog = started;
  while (checkpoint.completed < cases) {
    const batches = [];
    let remaining = cases - checkpoint.completed;
    for (let worker = 0; worker < options.jobs && remaining > 0; worker++) {
      const batch = [];
      for (let i = 0; i < batchSize && remaining > 0; i++, remaining--) {
        const next = queue.next();
        if (next.done) throw Error(`Catalogue épuisé à ${cases - remaining} cas. Augmentez --units.`);
        batch.push(next.value);
      }
      batches.push(explore(batch));
    }
    for (const batch of await Promise.all(batches)) for (const item of batch) record(item);
    await publish('search');
    if (performance.now() - lastLog > 30000) {
      console.log(`${checkpoint.completed}/${cases} · ${checkpoint.percent} % · maximum ${checkpoint.maxMoves} ${measure}`);
      lastLog = performance.now();
    }
  }

  await publish('verification');
  const ranked = consists ? [...new Map([
    ...Object.values(checkpoint.recordsByWagons), ...Object.values(checkpoint.bridgeRecordsByWagons), ...checkpoint.candidates
  ].map(c => [JSON.stringify([c.definition.id, c.start, c.goal]), c])).values()] : checkpoint.candidates;
  for (let i = checkpoint.verified.length; i < Math.min(ranked.length, verifyCount); i++) {
    const candidate = ranked[i];
    let check;
    try { check = verify(candidate, candidate.definition); }
    catch (error) { check = { status: 'invalid', error: error.message }; }
    checkpoint.verified.push({ ...candidate, check });
    console.log(`${check.status} · ${candidate.family} · ${candidate.moves} ${measure}`);
    await publish('verification');
  }
  const { buckets, ...report } = checkpoint;
  await save('campaign.json', {
    ...report, stage: 'finished',
    groups: Object.fromEntries(Object.entries(buckets).map(([key, { samples, histogram }]) =>
      [key, { samples, typical: median(histogram, samples), histogram }]))
  });
  await publish('finished');
}
