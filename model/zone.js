/**
 * Continuous slack zones, independent of track drawings and spatial grids.
 * Constraints have the octagonal form ±x ±y <(=) c, or ±x <(=) c.
 * Constants are binary rationals (precision at most 2^-16) in a declared unit.
 * This supports conditioning on a concrete presentation pose without rail cells.
 * A numerical witness is diagnostic only.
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
  if (variables.length > 128) throw Error('Calcul limité à 128 variables de marge.');
  const index = new Map(variables.map((name, i) => [name, i]));
  const size = variables.length * 2;
  let matrix = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => i === j ? bound(0) : infinity()));
  let empty = false;
  const put = (i, j, b) => {
    matrix[i][j] = min(matrix[i][j], b);
    matrix[j ^ 1][i ^ 1] = min(matrix[j ^ 1][i ^ 1], b);
  };
  for (const constraint of constraints) {
    if (typeof constraint.bound !== 'number' || !Number.isSafeInteger(constraint.bound * 65536) || Math.abs(constraint.bound) > 1e9 || (constraint.strict != null && typeof constraint.strict !== 'boolean')) throw Error('Borne métrique invalide.');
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
    constraints() {
      if (empty) return [{ terms: [], bound: -1 }];
      const output = [];
      for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) {
        if (i === j || i * size + j > (j ^ 1) * size + (i ^ 1) || !Number.isFinite(matrix[i][j].value)) continue;
        // Strong closure may refine the precision of unary bounds.
        // Those binary bounds are redundant: retain the unary bounds instead.
        // This also keeps affine images/projected input in the declared unit.
        if (j !== (i ^ 1) && !tighter(matrix[i][j], half(add(matrix[i][i ^ 1], matrix[j ^ 1][j])))) continue;
        output.push({ terms: [{ variable: variables[i >> 1], coefficient: i % 2 ? -1 : 1 }, { variable: variables[j >> 1], coefficient: j % 2 ? 1 : -1 }], bound: matrix[i][j].value, strict: matrix[i][j].strict });
      }
      return output;
    },
    entails(constraint) {
      if (empty) return true;
      const sums = new Map();
      for (const t of constraint.terms || []) sums.set(t.variable, (sums.get(t.variable) || 0) + t.coefficient);
      const terms = [...sums].filter(([, c]) => c);
      let actual, target;
      if (!terms.length) { actual = bound(0); target = bound(constraint.bound, constraint.strict); }
      else if (terms.length === 1) {
        const [name, coefficient] = terms[0], i = index.get(name) * 2 + (coefficient < 0 ? 1 : 0);
        actual = matrix[i][i ^ 1]; target = bound(2 * constraint.bound / Math.abs(coefficient), constraint.strict);
      } else {
        const [[a, sa], [b, sb]] = terms;
        actual = matrix[index.get(a) * 2 + (sa < 0 ? 1 : 0)][index.get(b) * 2 + (sb > 0 ? 1 : 0)]; target = bound(constraint.bound, constraint.strict);
      }
      return !tighter(target, actual);
    },
    project(names) {
      if (names.some(name => !index.has(name))) throw Error('Variable de projection inconnue.');
      return solveZone(names, result.constraints().filter(c => c.terms.every(t => names.includes(t.variable))));
    },
    advance(name, direction) {
      if (!index.has(name) || ![1, -1].includes(direction)) throw Error('Translation symbolique invalide.');
      return solveZone(variables, result.constraints().filter(c => c.terms.reduce((s, t) => s + (t.variable === name ? t.coefficient : 0), 0) * direction <= 0));
    },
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
      // Respect the actual binary precision of the closed bounds when choosing
      // a strict diagnostic witness. Search never uses this witness.
      const precision = matrix.flat().filter(b => Number.isFinite(b.value)).reduce((smallest, b) => {
        let unit = 1;
        while (!Number.isSafeInteger(b.value / unit) && unit > 2 ** -30) unit /= 2;
        return Math.min(smallest, unit);
      }, 1);
      const epsilon = precision / (8 * (size + 1));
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

/** Exact affine image: new variables may split one old component in two.
 * Project unused source variables, substitute a representative for each retained
 * variable, then add the equalities relating its duplicate output variables.
 */
export function mapZone(zone, mapping) {
  if (new Set(mapping.map(m => m.name)).size !== mapping.length || mapping.some(m => !zone.variables.includes(m.from) || ![1, -1].includes(m.sign ?? 1) || !Number.isSafeInteger((m.offset ?? 0) * 65536))) throw Error('Image affine de marge invalide.');
  const representatives = new Map();
  for (const m of mapping) if (!representatives.has(m.from)) representatives.set(m.from, m);
  const kept = [...representatives.keys()];
  const projected = kept.length === zone.variables.length ? zone : zone.project(kept);
  const constraints = projected.constraints().map(c => {
    let rhs = c.bound;
    const terms = c.terms.map(t => {
      const m = representatives.get(t.variable), sign = m.sign || 1;
      rhs += t.coefficient * sign * (m.offset || 0);
      return { variable: m.name, coefficient: t.coefficient * sign };
    });
    return { terms, bound: rhs, strict: c.strict };
  });
  for (const m of mapping) {
    const representative = representatives.get(m.from);
    if (m === representative) continue;
    const sign = (m.sign || 1) * (representative.sign || 1), offset = (m.offset || 0) - sign * (representative.offset || 0);
    const terms = [{ variable: m.name, coefficient: 1 }, { variable: representative.name, coefficient: -sign }];
    constraints.push({ terms, bound: offset }, { terms: terms.map(t => ({ ...t, coefficient: -t.coefficient })), bound: -offset });
  }
  return solveZone(mapping.map(m => m.name), constraints);
}
