import { mkdir, writeFile } from 'node:fs/promises';
import { playCrossing } from '../tests/helpers/play-crossing.mjs';
import { crossing } from '../presentation/session.js';

const started = performance.now();
const { session, log } = playCrossing();
const report = {
  puzzle: crossing.id, source: crossing.source, clarification: crossing.clarification,
  solved: session.solved, interactions: log.length, movements: session.count,
  elapsedMs: performance.now() - started,
  scope: 'Partie de régression via les destinations locales et attelages, sans ancien moteur ; stratégie de test, pas résolution globale automatique.',
  assumptions: crossing.assumptions, trace: log
};
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/crossing-mouse-report.json', JSON.stringify(report, null, 2) + '\n');
console.log(`Croisement réussi : ${report.interactions} interactions, ${report.movements} déplacements, ${Math.round(report.elapsedMs)} ms. Rapport : artifacts/crossing-mouse-report.json`);
