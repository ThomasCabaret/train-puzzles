export const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export function stableJSON(value) {
  const normalize = v => Array.isArray(v) ? v.map(normalize) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(key => [key, normalize(v[key])])) : v;
  return JSON.stringify(normalize(value));
}
