import { mkdir, writeFile } from 'node:fs/promises';
import { compileNetwork } from '../model/network.js';
import { compileState } from '../model/state.js';
import { evaluateAbstractGoal } from '../model/abstract-goal.js';
import { examples } from '../model/examples.js';

const report = examples.map(example => {
  const model = compileNetwork(example.definition), state = compileState(model, example.initial), witness = state.witness();
  if (!state.zone.accepts(witness)) throw Error('Témoin non conforme.');
  return {
    puzzle: example.id, title: example.title, source: example.source,
    segments: model.definition.segments.length, junctions: model.definition.junctions.filter(j => j.kind !== 'buffer').length,
    vehicles: model.definition.stock.length, components: state.groups.size,
    initialStateFeasible: true, initiallySolved: evaluateAbstractGoal(state, example.goal),
    slackDomains: Object.fromEntries(state.zone.variables.map(name => [name, state.zone.bounds(name)])),
    assumptions: example.assumptions,
    scope: 'Validation du réseau, de l’état initial et des prédicats ; aucune affirmation de solvabilité du puzzle.'
  };
});
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/state-model-report.json', JSON.stringify(report, null, 2) + '\n');
for (const item of report) console.log(`${item.title}: ${item.segments} segments, ${item.vehicles} véhicules, état admissible, objectif ${item.initiallySolved ? 'déjà atteint' : 'non atteint'}.`);
console.log('Rapport : artifacts/state-model-report.json. Aucune interface graphique utilisée.');
