import { parse } from 'acorn';

export function updateGridSolution(source, mode, { maneuvers, actions, parking = [] }) {
  const { body } = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const declaration = body.find(node =>
    node.type === 'ExportNamedDeclaration' && node.declaration?.declarations?.[0]?.id.name === 'gridSolutions');
  const catalog = declaration?.declaration.declarations[0].init;
  if (catalog?.type !== 'ObjectExpression') throw Error('Catalogue des solutions introuvable.');

  const format = steps => steps.map(step => '    ' + JSON.stringify(step)).join(',\n');
  const finish = parking.length ? `, parking: [\n${format(parking)}\n  ]` : '';
  const solution = `{ maneuvers: ${maneuvers}, actions: [\n${format(actions)}\n  ]${finish} }`;
  const entry = catalog.properties.findLast(property => property.type === 'Property' && !property.computed &&
    (property.key.name ?? property.key.value) === mode);
  if (entry) return source.slice(0, entry.value.start) + solution + source.slice(entry.value.end);

  // An imported solution is overridden at the end of the catalog.
  const last = catalog.properties.at(-1);
  const insertion = last?.end ?? catalog.start + 1;
  return source.slice(0, insertion) +
    `${last ? ',' : ''}\n  ${JSON.stringify(mode)}: ${solution}` + source.slice(insertion);
}
