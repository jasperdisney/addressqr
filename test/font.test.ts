import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advance, FONT, nudge } from '../src/font.ts';
import { distanceToLine, flatten, type Point } from '../src/geometry.ts';

const LETTERS = Object.keys(FONT);

interface Line {
  points: Point[];
  radius: number;
}

const linesOf = (letter: string): Line[] =>
  FONT[letter]!.flatMap(({ path, width }) => flatten(path).map((points) => ({ points, radius: width / 2 })));

/** Distance from a point to the edge of a letter. Negative means inside. */
const distanceToEdge = (letter: Line[], x: number, y: number): number =>
  Math.min(...letter.flatMap(({ points, radius }) => points.slice(1).map((end, i) => distanceToLine(x, y, points[i]!, end) - radius)));

test('has every character an address can contain', () => {
  assert.deepEqual(new Set(LETTERS), new Set('0123456789abcdefABCDEF'));
});

test('keeps the edges of letters away from the centers of squares', () => {
  for (const letter of LETTERS) {
    const lines = linesOf(letter);
    // Every shift a letter can get from its neighbors.
    const shifts = new Set(['', ...LETTERS].flatMap((before) => ['', ...LETTERS].map((after) => nudge(before, letter, after))));
    for (const shift of shifts) {
      for (let y = -1; y <= 6; y++) {
        for (let x = -1; x <= 3; x++) {
          const distance = Math.abs(distanceToEdge(lines, x - shift, y));
          assert.ok(distance > 0.03, `${letter} shifted by ${shift} has an edge ${distance.toFixed(3)} from (${x}, ${y})`);
        }
      }
    }
  }
});

test('never lets two letters touch', () => {
  const outlines = new Map(LETTERS.map((letter) => [letter, linesOf(letter)]));
  const gapCache = new Map<string, number>();
  const gap = (left: string, right: string, distance: number): number => {
    const key = `${left}${right}${distance.toFixed(2)}`;
    if (!gapCache.has(key)) {
      const gaps = outlines.get(right)!.flatMap(({ points, radius }) =>
        points.map(([x, y]) => distanceToEdge(outlines.get(left)!, x + distance, y) - radius),
      );
      gapCache.set(key, Math.min(...gaps));
    }
    return gapCache.get(key)!;
  };

  for (const left of LETTERS) {
    for (const right of LETTERS) {
      for (const before of ['', ...LETTERS]) {
        for (const after of ['', ...LETTERS]) {
          const distance = advance(left, right) + nudge(left, right, after) - nudge(before, left, right);
          const clearance = gap(left, right, distance);
          assert.ok(clearance > 0.1, `${before}[${left}${right}]${after} leaves only ${clearance.toFixed(2)} squares`);
        }
      }
    }
  }
});
