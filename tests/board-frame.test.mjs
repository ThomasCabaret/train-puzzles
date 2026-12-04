import assert from 'node:assert/strict';
import test from 'node:test';
import { boardFrame } from '../src/board-frame.js';

const near = (a, b) => assert(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);

test('Le cadre centre les éléments visibles même si leur origine est décalée', () => {
  const bounds = { x: -110, y: 120, width: 460, height: 190 };
  for (const [width, height] of [[880, 300], [320, 525]]) {
    const [x, y, w, h] = boardFrame(bounds, width, height, 90 / 56);
    near(x + w / 2, bounds.x + bounds.width / 2);
    near(y + h / 2, bounds.y + bounds.height / 2);
    near(w / h, width / height);
    const margins = [(bounds.x - x) * width / w, (bounds.y - y) * height / h];
    near(Math.min(...margins), 16);
  }
});

test('Le cadrage et le zoom manuel respectent la taille maximale d’une graduation', () => {
  const bounds = { x: 25, y: -70, width: 162, height: 51 };
  const width = 1220, height = 720, max = 90 / 56;
  for (const requestedZoom of [0, 3]) {
    const [, , w] = boardFrame(bounds, width, height, max, requestedZoom);
    near(width / w * 56, 90);
  }
});
