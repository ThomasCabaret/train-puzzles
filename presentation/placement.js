import { compileState } from '../model/state.js';

export const fixed = (name, value) => [1, -1].map(coefficient => ({ terms: [{ variable: name, coefficient }], bound: coefficient * value }));

/** Condition the logical family on the actual metric pose, only for planning.
 * Presentation coordinates remain separate; this is never a reset to a more
 * convenient arbitrary witness in the middle of a maneuver.
 */
export function condition(logical, placement) {
  if (!logical.zone.accepts(placement)) throw Error('Placement extérieur à l’état logique.');
  return compileState(logical.model, { ...logical.state, guards: [...logical.zone.constraints(), ...logical.zone.variables.flatMap(name => fixed(name, placement[name]))] });
}

export function pickValue(bounds, preferred) {
  const { lower, upper, lowerStrict, upperStrict } = bounds;
  if (lower === upper) {
    if (lowerStrict || upperStrict) throw Error('Intervalle de réalisation vide.');
    return lower;
  }
  const lo = lower + (lowerStrict ? Math.min(.25, (upper - lower) / 4) : 0);
  const hi = upper - (upperStrict ? Math.min(.25, (upper - lower) / 4) : 0);
  const wanted = Math.max(lo, Math.min(hi, preferred ?? (lo + hi) / 2));
  for (const denominator of [4, 16, 256, 4096, 65536]) {
    const value = Math.max(Math.ceil(lo * denominator), Math.min(Math.floor(hi * denominator), Math.round(wanted * denominator))) / denominator;
    if (value >= lo && value <= hi) return value;
  }
  throw Error('Précision insuffisante pour réaliser cette manœuvre.');
}

/** Backwards reconstruction of ONE consistent realization of a whole local
 * plan. Only the selected powered component moves; all other poses are frozen.
 */
export function realize(start, transitions, finalPlacement) {
  const logical = [start, ...transitions.map(t => t.state)];
  const values = Array(logical.length); values[values.length - 1] = { ...finalPlacement };
  for (let i = transitions.length - 1; i >= 0; i--) {
    const { action, relation } = transitions[i], id = action.group;
    const bounds = { ...logical[i].zone.bounds(id) };
    const limit = values[i + 1][id] + relation.targetOffset - relation.sourceOffset;
    if (relation.sign === 1 && limit < bounds.upper) { bounds.upper = limit; bounds.upperStrict = false; }
    if (relation.sign === -1 && -limit > bounds.lower) { bounds.lower = -limit; bounds.lowerStrict = false; }
    values[i] = { ...values[i + 1], [id]: pickValue(bounds, relation.sign === 1 ? bounds.upper : bounds.lower) };
    if (!logical[i].zone.accepts(values[i])) throw Error('Le chemin ne possède pas de réalisation continue compatible.');
  }
  return transitions.map((transition, i) => ({ ...transition, from: { logical: logical[i], placement: values[i] }, to: { logical: logical[i + 1], placement: values[i + 1] } }));
}

export function mappedPlacement(placement, mapping) {
  return Object.fromEntries(mapping.map(m => [m.name, (m.sign ?? 1) * placement[m.from] + (m.offset ?? 0)]));
}
