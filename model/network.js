/** Fixed, metric port graph. No x/y, curves, rail cells or screen positions. */
import { stableJSON, compare } from './canonical.js';
const fail = message => { throw Error(message); };
const unique = (values, message) => { if (new Set(values).size !== values.length) fail(message); };
const endpointKey = e => JSON.stringify([e.junction, e.port]);

export function compileNetwork(input) {
  const definition = structuredClone(input);
  if (definition.version !== 1) fail('Version du modèle inconnue.');
  const rejectDrawing = object => {
    if (!object || typeof object !== 'object') return;
    for (const [key, value] of Object.entries(object)) {
      if (['x', 'y', 'svg', 'pixels', 'cells', 'geometry'].includes(key)) fail(`Donnée graphique interdite dans le modèle : ${key}`);
      rejectDrawing(value);
    }
  };
  rejectDrawing(definition);
  const rules = definition.rules || {};
  if (Object.keys(rules).some(key => !['pushing', 'pulling', 'switching'].includes(key))) fail('Règle non prise en charge par ce prototype.');
  definition.rules = { pushing: rules.pushing || 'coupled', pulling: rules.pulling || 'coupled', switching: rules.switching || 'implicit-free' };
  if (!['coupled', 'contact'].includes(definition.rules.pushing) || definition.rules.pulling !== 'coupled' || definition.rules.switching !== 'implicit-free') fail('Convention de manœuvre non prise en charge.');
  const { junctions, segments, stock } = definition;
  if (![junctions, segments, stock].every(Array.isArray)) fail('Réseau et matériel incomplets.');
  unique(junctions.map(j => j.id), 'Identifiant de jonction dupliqué.');
  unique(segments.map(s => s.id), 'Identifiant de segment dupliqué.');
  unique(stock.map(v => v.id), 'Identifiant de véhicule dupliqué.');
  const junctionById = Object.fromEntries(junctions.map(j => [j.id, j]));
  const segmentById = Object.fromEntries(segments.map(s => [s.id, s]));
  const stockById = Object.fromEntries(stock.map(v => [v.id, v]));
  const ports = new Map();
  for (const junction of junctions) {
    if (typeof junction.id !== 'string' || !junction.id || !Array.isArray(junction.ports) || !junction.ports.length) fail('Jonction invalide.');
    if (junction.ports.some(port => typeof port !== 'string' || !port)) fail('Identifiant de port invalide.');
    unique(junction.ports, 'Port de jonction dupliqué.');
    if (junction.kind === 'buffer') {
      if (junction.ports.length !== 1) fail('Un butoir a exactement un port.');
      junction.modes = [];
    }
    if (!Array.isArray(junction.modes)) fail('Passages de jonction manquants.');
    unique(junction.modes.map(m => m.id), 'Mode de jonction dupliqué.');
    for (const mode of junction.modes) {
      if (typeof mode.id !== 'string' || !mode.id) fail('Identifiant de mode invalide.');
      if (!Array.isArray(mode.routes)) fail('Liste de passages invalide.');
      const inMode = [];
      for (const route of mode.routes) {
        if (!Array.isArray(route.ports) || route.ports.length !== 2 || route.ports[0] === route.ports[1] || route.ports.some(p => !junction.ports.includes(p))) fail('Passage entre ports invalide.');
        route.resource ??= junction.id;
        if (typeof route.resource !== 'string' || !route.resource) fail('Ressource de passage invalide.');
        inMode.push(...route.ports);
      }
      unique(inMode, 'Un port ne peut emprunter deux passages dans le même mode.');
    }
  }
  for (const segment of segments) {
    if (typeof segment.id !== 'string' || !segment.id || !Number.isSafeInteger(segment.length) || segment.length <= 0 || segment.length > 1e6) fail('Longueur de segment invalide.');
    for (const end of [segment.from, segment.to]) {
      if (!end || !junctionById[end.junction]?.ports.includes(end.port)) fail('Extrémité de segment inconnue.');
      const key = endpointKey(end);
      if (ports.has(key)) fail('Deux segments occupent le même port.');
      ports.set(key, segment.id);
    }
    if (segment.admits?.kinds && (!Array.isArray(segment.admits.kinds) || segment.admits.kinds.some(k => !['engine', 'wagon'].includes(k)))) fail('Restriction de type invalide.');
    if (segment.admits?.excluded && (!Array.isArray(segment.admits.excluded) || segment.admits.excluded.some(id => !Object.hasOwn(stockById, id)))) fail('Véhicule exclu inconnu.');
    for (const field of ['maxHeight', 'maxMass']) if (segment.admits?.[field] != null && (!Number.isFinite(segment.admits[field]) || segment.admits[field] < 0)) fail('Restriction métrique invalide.');
    if (segment.reserves != null && !Array.isArray(segment.reserves)) fail('Liste de réservations invalide.');
    for (const reservation of segment.reserves || []) {
      if (!reservation || typeof reservation !== 'object') fail('Réservation de dégagement invalide.');
      const junction = junctionById[reservation.junction];
      if (!junction || !Array.isArray(reservation.ports) || reservation.ports.length !== 2 || reservation.ports[0] === reservation.ports[1] || !junction.modes.some(m => m.routes.some(r => reservation.ports.every(p => r.ports.includes(p))))) fail('Réservation de dégagement invalide.');
    }
    if (segment.reserves) segment.reserves = segment.reserves.map(r => ({ junction: r.junction, ports: [...r.ports].sort() })).sort((a, b) => compare(stableJSON(a), stableJSON(b)));
  }
  for (const junction of junctions) for (const port of junction.ports) if (!ports.has(endpointKey({ junction: junction.id, port }))) fail('Port sans segment.');
  for (const vehicle of stock) {
    if (typeof vehicle.id !== 'string' || !vehicle.id || !['engine', 'wagon'].includes(vehicle.kind) || !Number.isSafeInteger(vehicle.length) || vehicle.length <= 0 || vehicle.length > 1e6) fail('Véhicule invalide.');
    vehicle.powered ??= vehicle.kind === 'engine';
    if (typeof vehicle.powered !== 'boolean') fail('Motorisation invalide.');
    for (const end of ['front', 'rear']) {
      vehicle[end] ??= {};
      vehicle[end].coupler ??= true;
      if (typeof vehicle[end].coupler !== 'boolean') fail('Attelage d’extrémité invalide.');
    }
    for (const field of ['height', 'mass']) if (vehicle[field] != null && (!Number.isFinite(vehicle[field]) || vehicle[field] < 0)) fail('Caractéristique de véhicule invalide.');
  }
  // Semantic identity deliberately excludes titles, colours and source notes.
  const signature = stableJSON({
    rules: definition.rules,
    junctions: junctions.map(j => ({ id: j.id, kind: j.kind, ports: [...j.ports].sort(), modes: j.modes.map(m => ({ id: m.id, routes: m.routes.map(r => ({ ports: [...r.ports].sort(), resource: r.resource })).sort((a, b) => compare(stableJSON(a), stableJSON(b))) })).sort((a, b) => compare(a.id, b.id)) })).sort((a, b) => compare(a.id, b.id)),
    segments: segments.map(s => ({ id: s.id, from: s.from, to: s.to, length: s.length, admits: s.admits || null, ...(s.reserves?.length ? { reserves: s.reserves } : {}) })).sort((a, b) => compare(a.id, b.id)),
    stock: stock.map(v => ({ id: v.id, kind: v.kind, length: v.length, powered: v.powered, front: v.front, rear: v.rear, height: v.height ?? null, mass: v.mass ?? null })).sort((a, b) => compare(a.id, b.id))
  });
  return { definition, junctionById, segmentById, stockById, signature };
}

export function segmentEnds(model, step) {
  const segment = model.segmentById[step.segment];
  if (!segment || ![1, -1].includes(step.direction)) fail('Parcours de segment invalide.');
  return step.direction === 1 ? [segment.from, segment.to] : [segment.to, segment.from];
}

export function matchingRoutes(model, from, to) {
  if (from.junction !== to.junction || from.port === to.port) return [];
  return model.junctionById[from.junction].modes.flatMap(mode => mode.routes.filter(route => route.ports.includes(from.port) && route.ports.includes(to.port)).map(route => ({ mode: mode.id, resource: route.resource })));
}

export function admitsVehicle(segment, vehicle) {
  if (segment.admits?.kinds && !segment.admits.kinds.includes(vehicle.kind)) return false;
  if (segment.admits?.excluded?.includes(vehicle.id)) return false;
  for (const [limit, attribute] of [['maxHeight', 'height'], ['maxMass', 'mass']]) {
    if (segment.admits?.[limit] != null && (vehicle[attribute] == null || vehicle[attribute] > segment.admits[limit])) return false;
  }
  return true;
}

export function buffer(id) { return { id, kind: 'buffer', ports: ['end'], modes: [] }; }
export function turnout(id, stem, branches) {
  return { id, kind: 'turnout', ports: [stem, ...branches], modes: branches.map(branch => ({ id: branch, routes: [{ ports: [stem, branch], resource: 'points' }] })) };
}
export function link(id, a, b) { return { id, kind: 'link', ports: [a, b], modes: [{ id: 'through', routes: [{ ports: [a, b], resource: 'through' }] }] }; }
