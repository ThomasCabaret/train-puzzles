import { BridgeSession } from './session.js';
import { condition } from './placement.js';
import { abstractKey } from './refinement.js';
import { moves, couple, split } from '../model/transitions.js';
import { bridgeScenario } from './bridge-scenario.js';

const transitionFor = (state, action) => {
  if (action.type === 'couple') return couple(state, action.a.group, action.a.side, action.b.group, action.b.side);
  if (action.type === 'split') return split(state, action.group, action.at);
  return [...moves(state, action.group, action.direction)].find(t => JSON.stringify(t.action) === JSON.stringify(action));
};
const name = id => ({ L: 'la locomotive', X: 'le wagon bleu', Y: 'le wagon rouge' })[id];

/** A searched symbolic scenario, realized before playback, then replayed through
 * the public session operations. No target board positions are stored in it.
 */
export function buildBridgeSolution() {
  const session = new BridgeSession(), start = condition(session.logical, session.placement), transitions = [];
  let state = start;
  for (const action of bridgeScenario.actions) {
    const t = transitionFor(state, action);
    if (!t) throw Error('Scénario du pont incompatible avec les règles.');
    transitions.push(t); state = t.state;
  }
  const targets = transitions.map(t => abstractKey(t.state)), visited = new Set(); let expanded = 0;
  function refineRoute(current, i) {
    if (i === transitions.length) return current.solved ? [] : null;
    if (++expanded > 2000) throw Error('Borne de recherche du raffinement atteinte.');
    const key = `${i}/${current.refined.key}`;
    if (visited.has(key)) return null;
    visited.add(key);
    const reference = transitions[i], candidates = [];
    if (reference.action.type === 'move') {
      const plan = current.plan('L');
      if (plan.limited) throw Error('Recherche locale du pont limitée.');
      for (const choice of plan.choices) if (abstractKey(choice.logical) === targets[i]) {
        const label = choice.legs.some(l => l.action.walk.some(s => s.segment === 'bridge')) ? 'Faire passer la locomotive seule sous le pont, sans déplacer les wagons.' : choice.kind === 'contact' ? 'Approcher la locomotive et son convoi jusqu’au contact, sans déplacer le wagon isolé.' : choice.kind === 'junction' ? 'Positionner un attelage à la jonction pour préparer la séparation.' : `Déplacer le convoi vers ${choice.segment === 'main' ? 'la voie principale' : choice.segment === 'left' ? 'l’arc gauche' : 'l’arc droit'}${choice.stop ? `, ${choice.stop.label}` : ''}.`;
        candidates.push({ type: 'move', vehicle: 'L', choice, label });
      }
    } else {
      const actions = reference.action.type === 'couple' ? current.couplings.map(t => t.action) : [...current.logical.groups.values()].flatMap(g => g.members.slice(1).map((_, k) => ({ type: 'split', group: g.id, at: k + 1 })));
      for (const action of actions) {
        const from = current.logical;
        const endVehicle = e => { const g = from.groups.get(e.group); return (e.side === 'start' ? g.members[0] : g.members.at(-1)).vehicle; };
        const ids = action.type === 'split' ? from.groups.get(action.group).members.slice(action.at - 1, action.at + 1).map(m => m.vehicle) : [endVehicle(action.a), endVehicle(action.b)];
        candidates.push({ type: 'coupling', vehicle: 'L', action, label: `${action.type === 'split' ? 'Dételer' : 'Atteler'} ${ids.map(name).join(' et ')}.` });
      }
    }
    for (const step of candidates) {
      const next = new BridgeSession({ ...current.serialize(), history: [] });
      step.type === 'move' ? next.commit(step.choice) : next.toggle(step.action);
      if (abstractKey(next.logical) !== targets[i]) continue;
      const rest = refineRoute(next, i + 1);
      if (rest) return [step, ...rest];
    }
    return null;
  }
  const steps = refineRoute(session, 0);
  if (!steps) throw Error('La solution logique ne possède pas de raffinement jouable avec les positions proposées.');
  return steps;
}
