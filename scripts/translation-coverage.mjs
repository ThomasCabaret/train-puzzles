import { parse as parseJavaScript } from 'acorn';
import { parseFragment } from 'parse5';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { messages, templateKey, translate, translateNodeText } from '../src/i18n.js';
import { visitVisibleText } from './localize-html.mjs';

async function sourceModules(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries.filter(entry => entry.isFile() && /\.[cm]?js$/.test(entry.name))
    .map(entry => join(entry.parentPath, entry.name));
}

export async function missingTranslations() {
  const missing = new Set();
  const check = (key, normalize = false) => {
    if (normalize) key = key.trim().replace(/\s+/g, ' ');
    if (!/\p{L}/u.test(key)) return key;
    try { if (normalize) translateNodeText(key, 'en', { strict: true }); else translate('en', key, {}, { strict: true }); }
    catch { missing.add(key); }
    return key;
  };
  function visit(node) {
    if (!node?.type) return;
    if (node.type === 'CallExpression' && node.callee?.name === 't' && typeof node.arguments[0]?.value === 'string') {
      check(node.arguments[0].value);
    }
    if (node.type === 'TaggedTemplateExpression' && ['msg', 'markup'].includes(node.tag.name)) {
      const source = templateKey(node.quasi.quasis.map(part => part.value.cooked));
      if (node.tag.name === 'msg') check(source);
      else visitVisibleText(parseFragment(source), text => check(text, true));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (typeof value === 'object') visit(value);
    }
  }
  const modules = (await Promise.all(['src', 'presentation'].map(sourceModules))).flat();
  for (const file of modules) visit(parseJavaScript(await readFile(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' }));
  for (const [source, translated] of Object.entries(messages)) {
    const placeholders = value => [...new Set(value.match(/\{\w+\}/g) || [])].sort().join(' ');
    if (placeholders(source) !== placeholders(translated)) throw Error(`Inconsistent translation placeholders: ${source}`);
  }
  return [...missing];
}
