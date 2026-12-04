import test from 'node:test';
import assert from 'node:assert/strict';
import { objectivePreview } from '../src/objective-preview.js';

function surface() {
  const events = new Map(), attributes = new Map();
  return {
    addEventListener(type, handler) { events.set(type, handler); },
    fire(type, data) { events.get(type)?.(data); },
    setAttribute(name, value) { attributes.set(name, value); },
    getAttribute(name) { return attributes.get(name); }
  };
}

test('Aperçu de l’objectif · survol, toucher temporaire et retour au jeu', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const button = surface(), stage = surface(), wrap = { scrollLeft: 70 }, classes = new Set();
  stage.querySelector = () => wrap;
  stage.classList = { add: name => classes.add(name), remove: name => classes.delete(name) };
  button.contains = target => target === button;
  const globals = { document: surface(), window: surface(), matchMedia: () => ({ matches: false }) };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });

  objectivePreview(button, stage, () => true);
  const isShown = () => classes.has('showing-objective');
  const tap = () => button.fire('click', { pointerType: 'touch', detail: 1 });
  button.fire('pointerenter', { pointerType: 'mouse' });
  assert(isShown());
  t.mock.timers.tick(2500);
  assert(isShown());
  button.fire('pointerleave');
  assert(!isShown());

  button.fire('pointerenter', { pointerType: 'touch' });
  assert(!isShown());
  tap();
  assert(isShown());
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  wrap.scrollLeft = 0;
  t.mock.timers.tick(1999);
  assert(isShown());
  t.mock.timers.tick(1);
  assert(!isShown());
  assert.equal(wrap.scrollLeft, 70);

  tap();
  t.mock.timers.tick(500);
  tap();
  assert(!isShown());
  tap();
  t.mock.timers.tick(1500);
  assert(isShown());
  globals.document.fire('pointerdown', { target: stage, pointerType: 'touch' });
  assert(!isShown());
  assert.equal(button.getAttribute('aria-pressed'), 'false');
});
