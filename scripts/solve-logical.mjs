import { mkdir, writeFile } from 'node:fs/promises';
import { examples } from '../model/examples.js';
import { search, replay } from '../model/search.js';

const requested = process.argv[2] || 'low-bridge', example = examples.find(e => e.id === requested);
if (!example) throw Error(`Puzzle inconnu : ${requested}`);
const result = search(example.definition, example.initial, example.goal, {
  maxStates: Number(process.env.SEARCH_LIMIT || 20000), maxMs: Number(process.env.SEARCH_MS || 30000), weight: Number(process.env.SEARCH_WEIGHT || 3),
  onProgress: p => console.log(`${example.id}: ${p.expanded} états développés, estimation ${p.distance}, profondeur ${p.depth}`)
});
if (result.status !== 'solved') { console.log(JSON.stringify(result)); process.exitCode = 1; }
else {
  const checked = replay(example.definition, example.initial, result.actions, example.goal);
  if (!checked.solved || checked.state.key !== result.final.key) throw Error('Le rejeu indépendant a échoué.');
  await mkdir('artifacts/logical-solutions', { recursive: true });
  const report = { puzzle: example.id, status: 'solved', expanded: result.expanded, generated: result.generated, elapsedMs: result.elapsedMs, actions: result.actions, replayVerified: true };
  await writeFile(`artifacts/logical-solutions/${example.id}.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(`Solution rejouée : ${result.actions.length} actions, ${result.expanded} états développés en ${Math.round(result.elapsedMs)} ms.`);
}
