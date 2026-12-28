// Arrow keys in the menus: every press goes somewhere, and going on in one direction comes round again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextFocus, readingOrder } from '../src/ui/focus.js';

const box = (x, y, w = 80, h = 20) => ({ left: x, right: x + w, top: y, bottom: y + h });
const walk = (rects, from, dx, dy, n) => { const seen = [from]; for (let i = 0; i < n; i++) seen.push(nextFocus(rects, seen[seen.length - 1], dx, dy)); return seen; };

const TITLE = [box(0, 0, 200), box(0, 30), box(120, 30), box(0, 60), box(120, 60), box(0, 90, 200), box(60, 120)];
const GRID = [...Array.from({ length: 7 }, (_, i) => box((i % 3) * 100, Math.floor(i / 3) * 40, 90, 30)), box(105, 130)];   // 3 + 3 + 1 cards, Back
const COLUMN = Array.from({ length: 4 }, (_, i) => box(0, i * 30));
const ROW = [box(0, 0), box(100, 2), box(200, 0)];

test('one row: right and left go round', () => {
  assert.deepEqual(walk(ROW, 0, 1, 0, 3), [0, 1, 2, 0]);
  assert.deepEqual(walk(ROW, 0, -1, 0, 3), [0, 2, 1, 0]);
});

test('one column: up and down go round, and so do left and right', () => {
  assert.deepEqual(walk(COLUMN, 0, 0, 1, 4), [0, 1, 2, 3, 0]);
  assert.deepEqual(walk(COLUMN, 0, 0, -1, 4), [0, 3, 2, 1, 0]);
  assert.deepEqual(walk(COLUMN, 0, 1, 0, 4), [0, 1, 2, 3, 0]);
});

test('title screen: down passes every row and comes back to the top', () => {
  assert.deepEqual(walk(TITLE, 0, 0, 1, 5), [0, 1, 3, 5, 6, 0]);
  assert.equal(nextFocus(TITLE, 0, 0, -1), 6);
  assert.equal(nextFocus(TITLE, 2, 0, 1), 4);
});

test('grid: right goes on in the next row; from the short last row up and down stay close', () => {
  assert.deepEqual(walk(GRID, 0, 1, 0, 8), [0, 1, 2, 3, 4, 5, 6, 7, 0]);
  assert.equal(nextFocus(GRID, 5, 0, 1), 7);   // no card under it: on to Back
  assert.equal(nextFocus(GRID, 6, 0, 1), 7);
  assert.equal(nextFocus(GRID, 7, 0, 1), 1);   // and round to the card over it
});

test('on every layout every button is reached with right alone, and no arrow is ever dead', () => {
  const garage = [box(0, 60, 20), box(180, 60, 20), box(300, 20), box(300, 50), box(300, 80), box(300, 110), box(0, 160)];
  for (const rects of [TITLE, GRID, COLUMN, ROW, garage]) {
    assert.deepEqual(readingOrder(rects).toSorted((a, b) => a - b), rects.map((_, i) => i));
    assert.equal(new Set(walk(rects, 0, 1, 0, rects.length)).size, rects.length);
    rects.forEach((_, i) => { assert.notEqual(nextFocus(rects, i, 1, 0), i); assert.notEqual(nextFocus(rects, i, -1, 0), i); });
  }
  assert.equal(nextFocus([box(0, 0)], 0, 1, 0), 0);
});
