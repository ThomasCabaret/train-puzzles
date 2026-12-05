import { parse, parseFragment, serialize } from 'parse5';
import { translateNodeText } from '../src/i18n.js';
import { puzzlePaths } from '../model/level-difficulty.js';
import { formationLevels } from '../model/formation-levels.js';

const textAttributes = new Set(['alt', 'aria-label', 'aria-description', 'placeholder', 'title']);
const attribute = (node, name) => node.attrs?.find(entry => entry.name === name);
const attr = (node, name) => attribute(node, name)?.value;

function find(node, match) {
  if (match(node)) return node;
  for (const child of node.childNodes || []) {
    const result = find(child, match);
    if (result) return result;
  }
}

const withClass = name => node => attr(node, 'class')?.split(/\s+/).includes(name);

function useFormation(page, puzzle) {
  attribute(find(page, node => node.tagName === 'body'), 'data-puzzle').value = puzzle.id;
  attribute(find(page, node => attr(node, 'name') === 'description'), 'content').value = puzzle.objective;
  find(page, node => node.tagName === 'title').childNodes[0].value = `${puzzle.title} · Les Aiguilleurs`;
  find(page, node => node.tagName === 'h1').childNodes[0].value = puzzle.title;
  find(find(page, withClass('puzzle-objective')), node => node.tagName === 'p').childNodes.at(-1).value = ` ${puzzle.objective}`;
  find(page, withClass('victory')).childNodes.find(node => node.tagName === 'div')
    .childNodes.find(node => node.tagName === 'p').childNodes[0].value = 'La rame est prête à repartir.';
  attribute(find(page, withClass('brand')), 'href').value = '../index.html';
  const links = find(page, withClass('top-links'));
  links.childNodes.unshift(parseFragment('<a class="text-button" href="./index.html">Tous les essais</a>').childNodes[0]);
}

function previewLinks(active) {
  return Object.values(formationLevels).map(({ id, title }) => {
    const link = parseFragment(`<a href="./${id}.html"></a>`).childNodes[0];
    link.childNodes.push({ nodeName: '#text', value: title, parentNode: link });
    if (active === id) link.attrs.push({ name: 'aria-current', value: 'page' });
    return link;
  });
}

function orderNavigation(page, preview, formation) {
  const nav = find(page, withClass('puzzle-nav'));
  if (!nav) return;
  if (preview) {
    attribute(nav, 'aria-label').value = 'Niveaux en essai';
    nav.childNodes = previewLinks(formation?.id);
  } else {
    const links = new Map(nav.childNodes.filter(node => node.tagName === 'a').map(node => [attr(node, 'href'), node]));
    if (links.size !== puzzlePaths.length || puzzlePaths.some(path => !links.has(path))) throw Error('Puzzle navigation and ranking are out of sync.');
    nav.childNodes = puzzlePaths.map(path => links.get(path));
  }
  const sequence = find(page, withClass('puzzle-sequence'));
  if (!sequence) return;
  const index = nav.childNodes.findIndex(link => attr(link, 'aria-current') === 'page');
  if (index < 0) throw Error('Missing active puzzle link.');
  sequence.childNodes = [['prev', 'Précédent', index - 1], ['next', 'Suivant', index + 1]].flatMap(([rel, action, position]) => {
    const link = nav.childNodes[position];
    if (!link) return [];
    const label = link.childNodes.map(child => child.value || '').join('');
    const next = parseFragment(`<a rel="${rel}" href="${attr(link, 'href')}">${action}</a>`).childNodes[0];
    next.attrs.push({ name: 'aria-label', value: `${action} · ${label}` });
    return [next];
  });
}

export function visitVisibleText(node, visit) {
  if (node.tagName === 'script' || node.tagName === 'style') return;
  if (node.nodeName === '#text') node.value = visit(node.value);
  for (const attr of node.attrs || []) {
    if (textAttributes.has(attr.name) || (attr.name === 'content' && node.attrs.some(x => x.name === 'name' && x.value === 'description'))) {
      attr.value = visit(attr.value);
    }
  }
  for (const child of node.childNodes || []) visitVisibleText(child, visit);
}

export function localizePage(source, language, localePath, { preview = false, formation } = {}) {
  const page = parse(source, { scriptingEnabled: false });
  const html = page.childNodes.find(node => node.tagName === 'html');
  html.attrs.find(attr => attr.name === 'lang').value = language;
  if (localePath) html.attrs.push({ name: 'data-locale-path', value: localePath });
  if (preview) {
    html.attrs.push({ name: 'data-preview', value: '' });
    const head = find(page, node => node.tagName === 'head');
    head.childNodes.push(parseFragment('<meta name="robots" content="noindex">').childNodes[0]);
  }
  if (formation) useFormation(page, formation);
  orderNavigation(page, preview, formation);
  if (language === 'en') visitVisibleText(page, text => translateNodeText(text, language, { strict: true }));
  return serialize(page);
}
