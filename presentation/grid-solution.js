import { t, msg } from '../src/i18n.js';
import { demonstrationEndsAllowed, gridCatalog } from '../model/grid-catalog.js';
import { gridSolutions } from '../model/grid-solutions.js';
import { GridSession } from './grid-session.js';
import { stockStyle } from './scene.js';

export function prepareGridSolution(mode, railLabel) {
  const puzzle = gridCatalog[mode], session = new GridSession(puzzle);
  const proof = gridSolutions[mode];
  if (!proof) throw Error(t('Solution indisponible pour ce puzzle.'));
  const replayManeuvers = proof.replayManeuvers ?? proof.maneuvers;
  const vehicleName = id => {
    if (puzzle.labels && id.startsWith('W')) return msg`le ${t(stockStyle[id].label).toLowerCase()}`;
    return id === 'L' ? t('la locomotive') : id.startsWith('L') ? msg`la locomotive ${id.slice(1)}` : msg`le wagon ${id}`;
  };
  const positions = {
    west: t('la voie de gauche'), east: t('la voie de droite'), lead: t('l’approche du garage'), siding: t('le garage'),
    base: t('la voie de départ'), north: t('le garage supérieur'), left: t('l’arc gauche'), right: t('l’arc droit'),
    main: t('la voie principale'), bridge: t('le passage sous le pont')
  };
  if (mode.startsWith('school')) Object.assign(positions, { left: t('le bras gauche'), right: t('le bras droit') });
  const steps = [];
  const actions = proof.actions.concat(proof.parking || []);
  for (const [index, action] of actions.entries()) {
    const parking = index >= proof.actions.length;
    if (index === proof.actions.length && (!session.solved || session.count !== replayManeuvers)) throw Error(t('Objectif non atteint avant le dégagement.'));
    if (action.type === 'move') {
      const { grid, current } = session;
      const actor = current.groups.find(g => grid.stock[g.rank].id === action.vehicle);
      const turn = actor && [...grid.moves(current, actor)].find(t => t.direction === action.direction &&
        t.moved.cells.every((cell, i) => cell === action.cells[i]) && t.moved.cells.length === action.cells.length);
      if (!turn) throw Error(t('Manœuvre de démonstration introuvable.'));
      const vehicle = grid.stock[actor.members.map(Math.abs).find(id => grid.stock[id].powered)].id;
      const choice = session.choice([turn], vehicle);
      steps.push({ type: 'move', vehicle, choice, parking, get label() {
        const named = railLabel?.(choice.segment) ?? puzzle.labels?.[choice.segment];
        const position = named ? `« ${t(named)} »` : positions[choice.segment];
        const destination = choice.segment ? msg`${position}, repère ${choice.repere}` : t('la position indiquée près de l’aiguillage');
        const movement = msg`Amener ${vehicleName(vehicle)} vers ${destination}.`;
        return (parking ? t('Placement final. ') : '') + movement;
      } });
      session.commit(choice);
    } else {
      const left = action.type === 'split' ? session.logical.groups.get(action.group).members[action.at - 1] :
        session.logical.groups.get(action.a.group).members.at(action.a.side === 'start' ? 0 : -1);
      const right = action.type === 'split' ? session.logical.groups.get(action.group).members[action.at] :
        session.logical.groups.get(action.b.group).members.at(action.b.side === 'start' ? 0 : -1);
      steps.push({ type: 'coupling', vehicle: left.vehicle, label: msg`${action.type === 'split' ? t('Dételer') : t('Atteler')} ${vehicleName(left.vehicle)} et ${vehicleName(right.vehicle)}.`, action, parking });
      session.toggle(action);
    }
    if (parking && !session.solved) throw Error(t('Le dégagement a modifié l’objectif atteint.'));
  }
  const parkingMoves = steps.filter(step => step.parking && step.type === 'move').length;
  if (!session.solved || session.count !== replayManeuvers + parkingMoves) throw Error(t('Le rejeu de la solution a échoué.'));
  if (!demonstrationEndsAllowed(session.grid, puzzle, session.current)) throw Error(t('Un aiguillage reste occupé à la fin de la démonstration.'));
  return { steps, target: { logical: session.logical, placement: session.placement } };
}

export const buildGridSolution = mode => prepareGridSolution(mode).steps;
