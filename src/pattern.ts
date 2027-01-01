import type { Stroke } from './geometry.ts';
import { at, columnOf, isCorner, rowOf, SIZE } from './qr.ts';
import { TEXT_SQUARES } from './text.ts';

/**
 * The pattern around the text. Dark squares that sit next to each other are drawn as one line, and
 * a dark square on its own becomes a dot. Lines follow the shape of the space they are in: up and
 * down in the narrow strip between the two right-hand corners, across everywhere else.
 */
const LINE_WIDTH = 0.86;

const isInSideStrip = (square: number): boolean => columnOf(square) >= 30 && rowOf(square) >= 8 && rowOf(square) <= 28;

const PATTERN_SQUARES: readonly number[] = (() => {
  const text = new Set(TEXT_SQUARES);
  return Array.from({ length: SIZE * SIZE }, (_, square) => square).filter((square) => !isCorner(square) && !text.has(square));
})();

/** Stands for "no neighbor". No square has this number, so looking it up is never dark. */
const NONE = SIZE * SIZE;

/** For every pattern square, the one at the given offset if it belongs to the same part of the pattern. */
function neighbors(offset: (inStrip: boolean) => readonly [dx: number, dy: number]): Uint16Array {
  const pattern = new Set(PATTERN_SQUARES);
  const table = new Uint16Array(NONE + 1).fill(NONE);
  for (const square of PATTERN_SQUARES) {
    const [dx, dy] = offset(isInSideStrip(square));
    const [x, y] = [columnOf(square) + dx, rowOf(square) + dy];
    const isOnGrid = x >= 0 && x < SIZE && y >= 0 && y < SIZE;
    const neighbor = at(x, y);
    if (isOnGrid && pattern.has(neighbor) && isInSideStrip(neighbor) === isInSideStrip(square)) table[square] = neighbor;
  }
  return table;
}

const NEXT_ON_LINE = neighbors((inStrip) => (inStrip ? [0, 1] : [1, 0]));
const PREVIOUS_ON_LINE = neighbors((inStrip) => (inStrip ? [0, -1] : [-1, 0]));
const BESIDE_LINE = neighbors((inStrip) => (inStrip ? [-1, 0] : [0, -1]));

/** Every 2x2 block that lies completely inside the pattern. */
const BLOCKS: readonly (readonly [number, number, number, number])[] = (() => {
  const pattern = new Set(PATTERN_SQUARES);
  return PATTERN_SQUARES.filter((square) => columnOf(square) > 0 && rowOf(square) > 0)
    .map((square) => [square, square - 1, square - SIZE, square - SIZE - 1] as const)
    .filter((block) => block.every((square) => pattern.has(square)));
})();

const isDot = (modules: Uint8Array, square: number): boolean =>
  modules[square] === 1 && modules[PREVIOUS_ON_LINE[square]!] !== 1 && modules[NEXT_ON_LINE[square]!] !== 1;

/** Scores how messy the pattern looks. Lower is better; only comparisons matter. */
export function untidiness(modules: Uint8Array): number {
  let score = 0;
  for (const [a, b, c, d] of BLOCKS) {
    const dark = modules[a]! + modules[b]! + modules[c]! + modules[d]!;
    if (dark === 4) score += 5; // a heavy lump
    if (dark === 0) score += 0.5; // an empty patch
  }
  for (const square of PATTERN_SQUARES) {
    if (!isDot(modules, square)) continue;
    score += 1; // a loose dot
    if (isDot(modules, BESIDE_LINE[square]!)) score += 3; // two loose dots side by side
  }
  return score;
}

/** Draws the pattern as lines and dots. */
export function drawPattern(modules: Uint8Array): Stroke[] {
  const lines: string[] = [];
  for (const start of PATTERN_SQUARES) {
    if (modules[start] !== 1 || modules[PREVIOUS_ON_LINE[start]!] === 1) continue;
    let end = start;
    while (modules[NEXT_ON_LINE[end]!] === 1) end = NEXT_ON_LINE[end]!;
    lines.push(`M${columnOf(start) + 0.5} ${rowOf(start) + 0.5} L${columnOf(end) + 0.5} ${rowOf(end) + 0.5}`);
  }
  return [{ path: lines.join(' '), width: LINE_WIDTH }];
}
