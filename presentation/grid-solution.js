import { demonstrationEndsAllowed, gridCatalog } from '../model/grid-catalog.js';
import { gridSolutions } from '../model/grid-solutions.js';
import { GridSession } from './grid-session.js';
import { stockStyle } from './scene.js';

export function prepareGridSolution(mode) {
  const puzzle = gridCatalog[mode], session = new GridSession(puzzle);
  const proof = gridSolutions[mode];
  if (!proof) throw Error('Solution indisponible pour ce puzzle.');
  const vehicleName = id => {
    if (puzzle.labels && id.startsWith('W')) return `le ${stockStyle[id].label.toLowerCase()}`;
    return id === 'L' ? 'la locomotive' : id.startsWith('L') ? `la locomotive ${id.slice(1)}` : `le wagon ${id}`;
  };
  const positions = {
    west: 'la voie de gauche', east: 'la voie de droite', lead: 'l’approche du garage', siding: 'le garage',
    base: 'la voie de départ', north: 'le garage supérieur', left: 'l’arc gauche', right: 'l’arc droit',
    main: 'la voie principale', bridge: 'le passage sous le pont'
  };
  if (mode.startsWith('school')) Object.assign(positions, { left: 'le bras gauche', right: 'le bras droit' });
  const steps = [];
  const actions = proof.actions.concat(proof.parking || []);
  for (const [index, action] of actions.entries()) {
    const parking = index >= proof.actions.length;
    if (index === proof.actions.length && (!session.solved || session.count !== proof.maneuvers)) throw Error('Objectif non atteint avant le dégagement.');
    if (action.type === 'move') {
      const { grid, current } = session;
      const actor = current.groups.find(g => grid.stock[g.rank].id === action.vehicle);
      const turn = actor && [...grid.moves(current, actor)].find(t => t.direction === action.direction &&
        t.moved.cells.every((cell, i) => cell === action.cells[i]) && t.moved.cells.length === action.cells.length);
      if (!turn) throw Error('Manœuvre de démonstration introuvable.');
      const vehicle = grid.stock[actor.members.map(Math.abs).find(id => grid.stock[id].powered)].id;
      const choice = session.choice([turn], vehicle);
      const position = puzzle.labels ? `« ${puzzle.labels[choice.segment]} »` : positions[choice.segment];
      const destination = choice.segment ? `${position}, repère ${choice.repere}` : 'la position indiquée près de l’aiguillage';
      steps.push({ type: 'move', vehicle, label: `${parking ? 'Dégagement final. ' : ''}Amener ${vehicleName(vehicle)} vers ${destination}.`, choice, parking });
      session.commit(choice);
    } else {
      const left = action.type === 'split' ? session.logical.groups.get(action.group).members[action.at - 1] :
        session.logical.groups.get(action.a.group).members.at(action.a.side === 'start' ? 0 : -1);
      const right = action.type === 'split' ? session.logical.groups.get(action.group).members[action.at] :
        session.logical.groups.get(action.b.group).members.at(action.b.side === 'start' ? 0 : -1);
      steps.push({ type: 'coupling', vehicle: left.vehicle, label: `${action.type === 'split' ? 'Dételer' : 'Atteler'} ${vehicleName(left.vehicle)} et ${vehicleName(right.vehicle)}.`, action, parking });
      session.toggle(action);
    }
    if (parking && !session.solved) throw Error('Le dégagement a modifié l’objectif atteint.');
  }
  const parkingMoves = steps.filter(step => step.parking && step.type === 'move').length;
  if (!session.solved || session.count !== proof.maneuvers + parkingMoves) throw Error('Le rejeu de la solution minimale a échoué.');
  if (!demonstrationEndsAllowed(session.grid, puzzle, session.current)) throw Error('Un aiguillage reste occupé à la fin de la démonstration.');
  return { steps, target: { logical: session.logical, placement: session.placement } };
}

export const buildGridSolution = mode => prepareGridSolution(mode).steps;
