import { defaultTreeAdapter as tree, parse, parseFragment, serialize } from 'parse5';
import { translateNodeText } from '../src/i18n.js';
import { puzzlePath } from '../model/level-difficulty.js';
import { previewLinks, publicLinks } from './puzzle-pages.mjs';

const textAttributes = new Set(['alt', 'aria-label', 'aria-description', 'placeholder', 'title']);
const attribute = (node, name) => node?.attrs?.find(entry => entry.name === name);
const attr = (node, name) => attribute(node, name)?.value;

function find(node, match) {
  if (match(node)) return node;
  for (const child of node.childNodes || []) {
    const result = find(child, match);
    if (result) return result;
  }
}

const withClass = name => node => attr(node, 'class')?.split(/\s+/).includes(name);
const tagged = tagName => node => node.tagName === tagName;
const withId = id => node => attr(node, 'id') === id;
const setText = (node, text) => {
  for (const child of [...node.childNodes]) tree.detachNode(child);
  tree.insertText(node, text);
};

function setPuzzleCopy(page, puzzle, preview) {
  attribute(find(page, tagged('body')), 'data-puzzle').value = puzzle.id;
  attribute(find(page, node => attr(node, 'name') === 'description'), 'content').value = puzzle.description || puzzle.objective;
  setText(find(page, tagged('title')), `${puzzle.title} · Les Aiguilleurs`);
  setText(find(page, tagged('h1')), puzzle.title);
  const desktopObjective = find(page, withClass('desktop-objective'));
  const portraitObjective = find(page, withClass('portrait-objective'));
  const credit = find(page, withClass('puzzle-credit'));
  const victory = find(page, withClass('victory')), eyebrow = find(victory, withClass('eyebrow'));
  const footer = find(page, withClass('main-footer'));
  if (puzzle.tutorial) {
    setText(desktopObjective, 'Intervertissez les wagons A et B dans le tiroir gauche, en les laissant attelés. Ramenez la locomotive à droite.');
    setText(portraitObjective, 'Inversez A et B dans le tiroir du haut, en les laissant attelés. Ramenez la locomotive en bas.');
    setText(credit, 'Tutoriel des Aiguilleurs');
    tree.detachNode(find(page, withId('tutorial-link')));
    tree.detachNode(find(page, withClass('puzzle-sequence')));
    tree.detachNode(footer.childNodes.filter(tagged('span')).at(-1));
  } else {
    setText(desktopObjective, puzzle.objective);
    if (puzzle.portraitObjective) {
      setText(portraitObjective, puzzle.portraitObjective);
    } else {
      desktopObjective.attrs = [];
      tree.detachNode(portraitObjective);
    }
    tree.detachNode(find(page, withClass('tutorial-guide')));
    tree.detachNode(find(page, withClass('tutorial-pointer')));
  }
  if (puzzle.credit) {
    setText(credit, 'D’après ');
    const source = puzzleLink(puzzle.source, puzzle.credit);
    source.attrs.push({ name: 'target', value: '_blank' }, { name: 'rel', value: 'noopener' });
    tree.appendChild(credit, source);
  }
  if (puzzle.victoryTitle) {
    eyebrow.attrs = eyebrow.attrs.filter(({ name }) => name !== 'hidden');
    setText(find(victory, tagged('h2')), puzzle.victoryTitle);
    setText(find(victory, tagged('p')), puzzle.victoryText);
  } else {
    tree.detachNode(eyebrow);
    if (puzzle.formation) setText(find(victory, tagged('p')), 'La rame est prête à repartir.');
  }
  if (puzzle.solutionIntro) {
    setText(find(find(page, withClass('solution-content')), tagged('p')), puzzle.solutionIntro);
  }
  if (preview) {
    attribute(find(page, withClass('brand')), 'href').value = '../index.html';
    attribute(find(page, withId('tutorial-link')), 'href').value = '../index.html?tutorial=1';
    const links = find(page, withClass('top-links'));
    const allPreviews = puzzleLink('./index.html', 'Tous les essais');
    allPreviews.attrs.push({ name: 'class', value: 'text-button' });
    tree.insertBefore(links, allPreviews, links.childNodes[0]);
  }
}

function puzzleLink(path, title) {
  const link = tree.createElement('a', 'http://www.w3.org/1999/xhtml', [{ name: 'href', value: path }]);
  tree.insertText(link, title);
  return link;
}

function orderNavigation(page, preview, puzzle) {
  const nav = find(page, withClass('puzzle-nav'));
  if (!nav) return;
  const active = puzzle && !puzzle.tutorial && (preview ? `./${puzzle.id}.html` : puzzlePath(puzzle.id));
  const links = preview ? previewLinks : publicLinks;
  if (preview) attribute(nav, 'aria-label').value = 'Niveaux en essai';
  for (const child of [...nav.childNodes]) tree.detachNode(child);
  for (const { path, title } of links) {
    const link = puzzleLink(path, title);
    if (path === active) link.attrs.push({ name: 'aria-current', value: 'page' });
    tree.appendChild(nav, link);
  }
  const play = find(page, node => attr(node, 'id') === 'tutorial-play');
  if (play) attribute(play, 'href').value = publicLinks[0].path;
  const sequence = find(page, withClass('puzzle-sequence'));
  if (!sequence) return;
  const index = links.findIndex(({ path }) => path === active);
  if (index < 0) throw Error('Missing active puzzle link.');
  for (const [rel, action, position] of [['prev', 'Précédent', index - 1], ['next', 'Suivant', index + 1]]) {
    const link = links[position];
    if (!link) continue;
    const control = puzzleLink(link.path, action);
    control.attrs.push({ name: 'rel', value: rel }, { name: 'aria-label', value: `${action} · ${link.title}` });
    tree.appendChild(sequence, control);
  }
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

export function localizePage(source, language, localePath, { preview = false, puzzle, goatCounterSite } = {}) {
  const page = parse(source, { scriptingEnabled: false });
  const html = page.childNodes.find(node => node.tagName === 'html');
  html.attrs.find(attr => attr.name === 'lang').value = language;
  if (localePath) html.attrs.push({ name: 'data-locale-path', value: localePath });
  if (goatCounterSite && puzzle && !preview) {
    html.attrs.push({ name: 'data-goatcounter-site', value: goatCounterSite });
    const notice = find(page, withId('audience-note'));
    notice.attrs = notice.attrs.filter(attr => attr.name !== 'hidden');
  }
  if (preview) {
    html.attrs.push({ name: 'data-preview', value: '' });
    const head = find(page, node => node.tagName === 'head');
    head.childNodes.push(parseFragment('<meta name="robots" content="noindex">').childNodes[0]);
  }
  if (puzzle) setPuzzleCopy(page, puzzle, preview);
  orderNavigation(page, preview, puzzle);
  if (language === 'en') visitVisibleText(page, text => translateNodeText(text, language, { strict: true }));
  return serialize(page);
}
