import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestDrop } from '../src/board-gestures.js';

test('Le glisser-déposer choisit une destination accessible à proximité', () => {
  const origin = { x: 0, y: 0 };
  const targets = [{ x: 40, y: 0 }, { x: 40, y: 38 }, { x: 84, y: 0 }];
  assert.equal(nearestDrop({ x: 44, y: 32 }, origin, targets, 28), 1);
  assert.equal(nearestDrop({ x: 81, y: 5 }, origin, targets, 28), 2);
  assert.equal(nearestDrop({ x: 54, y: 80 }, origin, targets, 28), null);
});

test('Ramener la prise au départ annule le déplacement et les destinations à égalité restent stables', () => {
  const origin = { x: 0, y: 0 };
  const targets = [{ x: 40, y: 0 }, { x: 40, y: 0 }];
  assert.equal(nearestDrop({ x: 7, y: 4 }, origin, targets, 30), null);
  assert.equal(nearestDrop({ x: 20, y: 0 }, origin, targets, 30), null);
  assert.equal(nearestDrop({ x: 40, y: 0 }, origin, targets, 30), 0);
});
