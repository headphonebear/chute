// The finger maths, without a finger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrag } from '../common/touch.js';

const straight = [{ x: 50, y: 0 }, { x: 0, y: 40 }];
const slanted = [{ x: 45, y: 20 }, { x: -20, y: 35 }];   // like the shaft, seen at an angle
// moves the finger in small steps, as a real one does
function pull(dx, dy, axes, n = 40) {
  const drag = createDrag(), steps = [];
  for (let i = 0; i < n; i++) steps.push(...drag.feed(dx / n, dy / n, ...axes));
  return steps;
}

test('the piece moves as many cells as the finger', () => {
  assert.deepEqual(pull(150, 0, straight), ['right', 'right', 'right']);
  assert.deepEqual(pull(0, -80, straight), ['up', 'up']);
});
test('along a slanted cell only that direction moves', () => {
  assert.deepEqual(pull(90, 40, slanted), ['right', 'right']);
  assert.deepEqual(pull(20, -35, slanted), ['up']);
});
test('a straight pull across the slanted shaft does not wander off', () => {
  assert.deepEqual(new Set(pull(160, 0, slanted)), new Set(['right']));
});
test('a trembling finger does nothing', () => {
  const drag = createDrag();
  for (let i = 0; i < 50; i++) assert.deepEqual(drag.feed(i % 2 ? 12 : -12, i % 2 ? -8 : 8, ...slanted), []);
});
