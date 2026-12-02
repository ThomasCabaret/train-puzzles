/**
 * Continuous slack zones, independent of track drawings and spatial grids.
 * Constraints have the octagonal form ±x ±y <(=) c, or ±x <(=) c.
 * Input constants are integers or half integers in a declared length unit.
 * Bounds use exact binary halves; a numerical witness is diagnostic only.
 */
const infinity = () => ({ value: Infinity, strict: false });
const bound = (value, strict = false) => ({ value: Object.is(value, -0) ? 0 : value, strict: Boolean(strict) });
const tighter = (a, b) => a.value < b.value || (a.value === b.value && a.strict && !b.strict);
const min = (a, b) => tighter(a, b) ? a : b;
const add = (a, b) => !Number.isFinite(a.value) || !Number.isFinite(b.value) ? infinity() : bound(a.value + b.value, a.strict || b.strict);
const half = a => bound(a.value / 2, a.strict);
const inconsistent = a => a.value < 0 || (a.value === 0 && a.strict);

export function solveZone(variables, constraints = []) {
  if (new Set(variables).size !== variables.length) throw Error('Variables de marge dupliquées.');
  if (variables.length > 64) throw Error('Prototype limité à 64 convois.');
  const index = new Map(variables.map((name, i) => [name, i]));
  const size = variables.length * 2;
  let matrix = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => i === j ? bound(0) : infinity()));
  let empty = false;
  const put = (i, j, b) => {
    matrix[i][j] = min(matrix[i][j], b);
    matrix[j ^ 1][i ^ 1] = min(matrix[j ^ 1][i ^ 1], b);
  };
  for (const constraint of constraints) {
    if (typeof constraint.bound !== 'number' || !Number.isSafeInteger(constraint.bound * 2) || Math.abs(constraint.bound) > 1e9 || (constraint.strict != null && typeof constraint.strict !== 'boolean')) throw Error('Borne métrique invalide.');
    const sums = new Map();
    for (const term of constraint.terms || []) {
      if (!index.has(term.variable) || ![1, -1].includes(term.coefficient)) throw Error('Terme de marge invalide.');
      sums.set(term.variable, (sums.get(term.variable) || 0) + term.coefficient);
    }
    const terms = [...sums].filter(([, coefficient]) => coefficient);
    if (terms.length === 0) {
      if (constraint.bound < 0 || (constraint.bound === 0 && constraint.strict)) empty = true;
    } else if (terms.length === 1) {
      const [name, coefficient] = terms[0];
      if (![1, -1, 2, -2].includes(coefficient)) throw Error('Contrainte non octogonale.');
      const i = index.get(name) * 2 + (coefficient < 0 ? 1 : 0);
      put(i, i ^ 1, bound(2 * constraint.bound / Math.abs(coefficient), constraint.strict));
    } else if (terms.length === 2 && terms.every(([, c]) => Math.abs(c) === 1)) {
      const [[a, sa], [b, sb]] = terms;
      put(index.get(a) * 2 + (sa < 0 ? 1 : 0), index.get(b) * 2 + (sb > 0 ? 1 : 0), bound(constraint.bound, constraint.strict));
    } else throw Error('Contrainte non octogonale.');
  }
  const closePaths = () => {
    for (let k = 0; k < size; k++) for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) matrix[i][j] = min(matrix[i][j], add(matrix[i][k], matrix[k][j]));
    empty ||= matrix.some((row, i) => inconsistent(row[i]));
  };
  if (!empty) {
    closePaths();
    // Strong closure: +x and -x denote the same variable with opposite signs.
    // Read the original closure throughout this pass (no order-dependent update).
    const closed = matrix;
    matrix = closed.map((row, i) => row.map((b, j) => min(b, half(add(closed[i][i ^ 1], closed[j ^ 1][j])))));
    empty ||= matrix.some((row, i) => inconsistent(row[i]));
    if (!empty) closePaths();
  }
  const result = {
    variables: [...variables], feasible: !empty, matrix,
    bounds(name) {
      if (!index.has(name)) throw Error('Marge inconnue.');
      const i = index.get(name) * 2;
      return {
        lower: -matrix[i ^ 1][i].value / 2, lowerStrict: matrix[i ^ 1][i].strict,
        upper: matrix[i][i ^ 1].value / 2, upperStrict: matrix[i][i ^ 1].strict
      };
    },
    accepts(values) {
      if (empty || variables.some(name => !Number.isFinite(values[name]))) return false;
      return constraints.every(c => {
        const lhs = (c.terms || []).reduce((sum, t) => sum + t.coefficient * values[t.variable], 0);
        return c.strict ? lhs < c.bound : lhs <= c.bound;
      });
    },
    witness() {
      if (empty) return null;
      if (size === 0) return {};
      // Strict input bounds have half-integer constants. This epsilon is below
      // the smallest possible positive simple-cycle slack divided by its size.
      const epsilon = 1 / (8 * (size + 1));
      const numeric = matrix.map(row => row.map(b => b.value - (b.strict ? epsilon : 0)));
      for (let k = 0; k < size; k++) for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) numeric[i][j] = Math.min(numeric[i][j], numeric[i][k] + numeric[k][j]);
      const potentials = numeric.map(row => Math.min(0, ...row));
      const values = Object.fromEntries(variables.map((name, i) => [name, (potentials[2 * i] - potentials[2 * i + 1]) / 2]));
      if (!result.accepts(values)) throw Error('Échec du témoin numérique : ne pas assimiler cet échec à une impossibilité.');
      return values;
    },
    canonical(transform = variables.map(name => ({ variable: name, sign: 1, offset: 0 }))) {
      if (empty) return 'empty';
      const translated = [];
      for (let i = 0; i < transform.length * 2; i++) {
        const ai = i % 2 === 0 ? 1 : -1, a = transform[i >> 1];
        if (!index.has(a.variable) || ![1, -1].includes(a.sign)) throw Error('Transformation de marge invalide.');
        const row = [];
        for (let j = 0; j < transform.length * 2; j++) {
          const aj = j % 2 === 0 ? 1 : -1, b = transform[j >> 1];
          const entry = matrix[index.get(a.variable) * 2 + (ai * a.sign < 0 ? 1 : 0)][index.get(b.variable) * 2 + (aj * b.sign < 0 ? 1 : 0)];
          row.push(Number.isFinite(entry.value) ? [entry.value + ai * a.offset - aj * b.offset, entry.strict ? 1 : 0] : null);
        }
        translated.push(row);
      }
      return JSON.stringify(translated);
    }
  };
  return result;
}
