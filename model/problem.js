import { compileNetwork } from './network.js';
import { compileState } from './state.js';
import { evaluateAbstractGoal } from './abstract-goal.js';
import { validateGoal } from './goal-definition.js';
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
  solved(state) { return evaluateAbstractGoal(state, this.goal); }
  solve(options) { return search(this.model, this.initial, this.goal, options); }
  replay(actions) { return replay(this.model, this.initial, actions, this.goal); }
}
