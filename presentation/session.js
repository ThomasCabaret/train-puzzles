import { examples } from '../model/examples.js';
import { compileNetwork } from '../model/network.js';
import { compileState, evaluateGoal } from '../model/state.js';
import { split, couple, couplingTransitions, applyLogicalAction } from '../model/transitions.js';
import { condition, mappedPlacement } from './placement.js';
import { destinations } from './planner.js';
import { refine } from './refinement.js';

export const crossing = examples.find(e => e.id === 'passing-trains');
export const bridge = examples.find(e => e.id === 'low-bridge');

/** Logical state and actual presentation pose have separate lifetimes. */
export class RailwaySession {
  constructor(puzzle, initialPlacement, stops = {}, saved) {
    this.puzzle = puzzle; this.initialPlacement = initialPlacement; this.stops = stops;
    this.model = compileNetwork(puzzle.definition); this.history = []; this.count = 0;
    this.logical = compileState(this.model, puzzle.initial);
    this.placement = { ...initialPlacement };
    if (saved) {
      if (saved.version !== 2 || saved.signature !== this.model.signature) throw Error('Sauvegarde incompatible.');
      this.restore(saved.current);
      this.history = (saved.history || []).slice(-100).filter(s => { try { const l = compileState(this.model, s.logical); return l.zone.accepts(s.placement); } catch { return false; } });
    }
    condition(this.logical, this.placement);
  }
  snapshot() { return { logical: structuredClone(this.logical.state), placement: { ...this.placement }, count: this.count }; }
  restore(snapshot) {
    const logical = compileState(this.model, snapshot.logical);
    if (!logical.zone.accepts(snapshot.placement) || !Number.isSafeInteger(snapshot.count) || snapshot.count < 0) throw Error('Sauvegarde invalide.');
    this.logical = logical; this.placement = { ...snapshot.placement }; this.count = snapshot.count;
  }
  serialize() { return { version: 2, signature: this.model.signature, current: this.snapshot(), history: this.history.slice(-100) }; }
  groupOf(vehicle) { return this.logical.vehicles.get(vehicle)?.group; }
  plan(vehicle) { return destinations(this.logical, this.placement, this.groupOf(vehicle), { stops: this.stops }); }
  get couplings() { return [...couplingTransitions(condition(this.logical, this.placement))]; }
  get solved() { return evaluateGoal(this.logical, this.puzzle.goal); }
  get refined() { return refine(this.logical, this.placement, this.stops); }
  remember() { this.history.push(this.snapshot()); this.history = this.history.slice(-100); }
  toggle(action) {
    const source = condition(this.logical, this.placement);
    const result = action.type === 'split' ? split(source, action.group, action.at) : action.type === 'couple' ? couple(source, action.a.group, action.a.side, action.b.group, action.b.side) : null;
    if (!result) throw Error('Cet attelage n’est pas disponible.');
    const placement = mappedPlacement(this.placement, result.relation.mapping);
    if (!result.state.zone.accepts(placement)) throw Error('L’attelage déplacerait le matériel.');
    this.remember(); this.logical = result.state; this.placement = placement;
  }
  commit(choice) {
    let logical = condition(this.logical, this.placement);
    if (logical.key !== choice.startKey) throw Error('La destination a expiré.');
    for (const leg of choice.legs) {
      if (!logical.zone.accepts(leg.from.placement)) throw Error('Départ incohérent.');
      logical = applyLogicalAction(logical, leg.action);
      if (!logical.zone.accepts(leg.to.placement)) throw Error('Arrivée incohérente.');
    }
    if (logical.key !== choice.logical.key || !logical.zone.accepts(choice.placement)) throw Error('Chemin incohérent.');
    this.remember(); this.logical = logical; this.placement = { ...choice.placement }; this.count++;
  }
  undo() { if (this.history.length) this.restore(this.history.pop()); }
  reset() {
    this.remember(); this.logical = compileState(this.model, this.puzzle.initial);
    this.placement = { ...this.initialPlacement }; this.count = 0;
  }
}

export class CrossingSession extends RailwaySession {
  constructor(saved) { super(crossing, { trainA: 2, trainB: 8 }, {}, saved); }
}
export const bridgeStops = {
  main: [{ id: 'near', anchor: 'start', label: 'près de l’aiguillage' }, { id: 'middle', anchor: 'center', label: 'au milieu' }, { id: 'far', anchor: 'end', label: 'au fond de la voie' }],
  left: [{ id: 'points', anchor: 'start', label: 'près de l’aiguillage' }, { id: 'middle', anchor: 'center', label: 'au milieu de l’arc' }, { id: 'bridge', anchor: 'end', label: 'avant le pont' }],
  right: [{ id: 'bridge', anchor: 'start', label: 'après le pont' }, { id: 'middle', anchor: 'center', label: 'au milieu de l’arc' }, { id: 'points', anchor: 'end', label: 'près de l’aiguillage' }],
  bridge: [{ id: 'middle', anchor: 'center', label: 'sous le pont' }]
};
export class BridgeSession extends RailwaySession {
  constructor(saved) { super(bridge, { locomotive: 3, blue: 2, red: 2 }, bridgeStops, saved); }
}
