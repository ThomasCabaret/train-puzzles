import { compileNetwork } from './network.js';
import { compileState, validateGoal, evaluateGoal } from './state.js';
import { successors, applyLogicalAction } from './transitions.js';
import { search, replay } from './search.js';

/** Executable headless problem: state construction, actions, search and replay. */
export class RailwayProblem {
  constructor(definition, initial, goal) {
    this.model = compileNetwork(definition);
    this.initial = structuredClone(initial);
    this.goal = structuredClone(goal);
    validateGoal(this.model, this.goal);
    compileState(this.model, this.initial);
  }
  initialState() { return compileState(this.model, this.initial); }
  next(state, options) { return [...successors(state, options)]; }
  apply(state, action) { return applyLogicalAction(state, action); }
  solved(state) { return evaluateGoal(state, this.goal); }
  solve(options) { return search(this.model, this.initial, this.goal, options); }
  replay(actions) { return replay(this.model, this.initial, actions, this.goal); }
}
