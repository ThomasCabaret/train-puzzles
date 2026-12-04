import { parse, parseFragment, serialize } from 'parse5';
import { translateNodeText } from '../src/i18n.js';
import { puzzlePaths } from '../model/level-difficulty.js';

const textAttributes = new Set(['alt', 'aria-label', 'aria-description', 'placeholder', 'title']);
const attr = (node, name) => node.attrs?.find(entry => entry.name === name)?.value;

function findByClass(node, name) {
  if (attr(node, 'class')?.split(/\s+/).includes(name)) return node;
  for (const child of node.childNodes || []) {
    const match = findByClass(child, name);
    if (match) return match;
  }
}

function orderNavigation(page) {
  const nav = findByClass(page, 'puzzle-nav');
  if (!nav) return;
  const links = new Map(nav.childNodes.filter(node => node.tagName === 'a').map(node => [attr(node, 'href'), node]));
  if (links.size !== puzzlePaths.length || puzzlePaths.some(path => !links.has(path))) throw Error('Puzzle navigation and ranking are out of sync.');
  nav.childNodes = puzzlePaths.map(path => links.get(path));
  const sequence = findByClass(page, 'puzzle-sequence');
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

export function localizePage(source, language, localePath) {
  const page = parse(source, { scriptingEnabled: false });
  const html = page.childNodes.find(node => node.tagName === 'html');
  html.attrs.find(attr => attr.name === 'lang').value = language;
  if (localePath) html.attrs.push({ name: 'data-locale-path', value: localePath });
  orderNavigation(page);
  if (language === 'en') visitVisibleText(page, text => translateNodeText(text, language, { strict: true }));
  return serialize(page);
}
