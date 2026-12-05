import { siteMessages } from './i18n/site.js';
import { gameMessages } from './i18n/game.js';
import { tutorialMessages } from './i18n/tutorial.js';
import { classicMessages } from './i18n/classic.js';

export const languagePreferenceKey = 'les-aiguilleurs:language';
export const messages = Object.assign(Object.create(null), siteMessages, gameMessages, tutorialMessages, classicMessages);
export const currentLanguage = () => globalThis.document?.documentElement.lang === 'en' ? 'en' : 'fr';

export function translate(language, source, values = {}, { strict = false } = {}) {
  const translation = language === 'en' ? messages[source] : source;
  if (strict && translation === undefined) throw Error(`Missing English translation: ${source}`);
  return (translation ?? source).replace(/\{(\w+)\}/g, (placeholder, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : placeholder);
}

export const t = (source, values) => translate(currentLanguage(), source, values);

export const templateKey = strings => strings.map((part, i) => i ? `{${i - 1}}${part}` : part).join('');
export const msg = (strings, ...values) => t(templateKey(strings), values);

export function translateNodeText(source, language, options) {
  const key = source.trim().replace(/\s+/g, ' ');
  if (!/\p{L}/u.test(key) || key === 'i') return source;
  const navigation = key.match(/^(Précédent|Suivant) · (.+)$/);
  const title = key.match(/^(.+) · Les Aiguilleurs$/);
  const tr = text => translate(language, text, {}, options);
  const value = navigation ? `${tr(navigation[1])} · ${tr(navigation[2])}` :
    title ? `${tr(title[1])} · ${tr('Les Aiguilleurs')}` : tr(key);
  return source.replace(/\S(?:[\s\S]*\S)?/, () => value);
}

// Translate authored HTML fragments before inserting their escaped values or
// nested markup. Placeholders can move within a sentence in either language.
export function markup(strings, ...values) {
  if (currentLanguage() === 'fr') return String.raw({ raw: strings }, ...values);
  const element = document.createElement('template');
  element.innerHTML = templateKey(strings);
  const walk = document.createTreeWalker(element.content, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node; (node = walk.nextNode());) {
    if (node.nodeType === Node.TEXT_NODE) node.data = translateNodeText(node.data, 'en');
    else for (const attr of node.attributes) {
      if (['aria-label', 'title', 'alt'].includes(attr.name)) attr.value = translateNodeText(attr.value, 'en');
    }
  }
  return element.innerHTML.replace(/\{(\d+)\}/g, (token, key) => Object.hasOwn(values, key) ? values[key] : token);
}

export const movesLabel = count => t(count === 1 ? '{count} manœuvre' : '{count} manœuvres', { count });

export function languageButton(className = '') {
  const target = currentLanguage() === 'fr' ? 'en' : 'fr';
  const control = document.createElement('button');
  control.type = 'button';
  control.className = className;
  control.lang = target;
  control.textContent = target === 'en' ? 'English' : 'Français';
  control.setAttribute('aria-label', target === 'en' ? 'Switch to English' : 'Passer en français');
  control.addEventListener('click', () => {
    try { localStorage.setItem(languagePreferenceKey, target); } catch { /* The explicit URL also selects the language. */ }
    const here = new URL(location.href);
    const { dataset } = document.documentElement;
    const directory = Object.hasOwn(dataset, 'preview') ? 'essais/' : '';
    const depth = Number(Boolean(dataset.localePath)) + Number(Boolean(directory));
    const root = new URL('../'.repeat(depth) || './', here);
    const next = new URL(`${target}/${directory}${here.pathname.split('/').at(-1)}`, root);
    next.search = here.search;
    next.hash = here.hash;
    location.assign(next);
  });
  return control;
}
