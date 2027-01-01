/**
 * The parts of the QR standard (ISO/IEC 18004) that this symbol needs: version 5, error
 * correction level L. That size has a single error correction block, which is what lets
 * `steer.ts` control most of the picture.
 *
 * Squares are numbered row by row as they appear on screen. The symbol is shown turned 90 degrees
 * clockwise, which moves the address data to the bottom and leaves the middle free for the text.
 * Scanners read QR codes at any angle, so nothing changes for them.
 */

/** Squares along each side, without the white margin. */
export const SIZE = 37;
export const DATA_BYTES = 108;
export const CHECK_BYTES = 26;

/** Number of the square at column `x`, row `y`, as shown on screen. */
export const at = (x: number, y: number): number => y * SIZE + x;
export const columnOf = (square: number): number => square % SIZE;
export const rowOf = (square: number): number => Math.floor(square / SIZE);

/** Number of the square at a position given in the coordinates of the QR standard. */
const fromStandard = (column: number, row: number): number => at(SIZE - 1 - row, column);

/** The eight mask patterns of the standard: true where a mask inverts the square. */
const MASKS: ((column: number, row: number) => boolean)[] = [
  (c, r) => (c + r) % 2 === 0,
  (_, r) => r % 2 === 0,
  (c) => c % 3 === 0,
  (c, r) => (c + r) % 3 === 0,
  (c, r) => (Math.floor(c / 3) + Math.floor(r / 2)) % 2 === 0,
  (c, r) => ((c * r) % 2) + ((c * r) % 3) === 0,
  (c, r) => (((c * r) % 2) + ((c * r) % 3)) % 2 === 0,
  (c, r) => (((c + r) % 2) + ((c * r) % 3)) % 2 === 0,
];
export const MASK_COUNT = MASKS.length;

/** The big squares in three corners and the small one near the fourth, with their white rims. */
const corners = new Map<number, boolean>();
/** Every square whose color the standard fixes: the corners, the dotted timing lines, the format. */
const fixed = new Map<number, boolean>();

for (let i = 0; i < SIZE; i++) {
  fixed.set(fromStandard(6, i), i % 2 === 0);
  fixed.set(fromStandard(i, 6), i % 2 === 0);
}
for (const [column, row, reach] of [[3, 3, 4], [SIZE - 4, 3, 4], [3, SIZE - 4, 4], [30, 30, 2]] as const) {
  for (let dr = -reach; dr <= reach; dr++) {
    for (let dc = -reach; dc <= reach; dc++) {
      const [c, r] = [column + dc, row + dr];
      if (c < 0 || c >= SIZE || r < 0 || r >= SIZE) continue;
      const ring = Math.max(Math.abs(dc), Math.abs(dr));
      corners.set(fromStandard(c, r), reach === 4 ? ring !== 2 && ring !== 4 : ring !== 1);
    }
  }
}
for (const [square, dark] of corners) fixed.set(square, dark);
for (const square of formatSquares(0).keys()) fixed.set(square, false);

export const isCorner = (square: number): boolean => corners.has(square);

/** The format squares tell a scanner the error correction level and the mask. Both copies are returned. */
function formatSquares(mask: number): Map<number, boolean> {
  const LEVEL_L = 0b01;
  const data = (LEVEL_L << 3) | mask;
  let remainder = data;
  for (let i = 0; i < 10; i++) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  const bits = ((data << 10) | remainder) ^ 0x5412;

  const squares = new Map<number, boolean>();
  for (let i = 0; i < 15; i++) {
    const dark = ((bits >>> i) & 1) === 1;
    const aroundCorner = i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8];
    const splitCopy = i < 8 ? [SIZE - 1 - i, 8] : [8, SIZE - 15 + i];
    squares.set(fromStandard(aroundCorner[0]!, aroundCorner[1]!), dark);
    squares.set(fromStandard(splitCopy[0]!, splitCopy[1]!), dark);
  }
  squares.set(fromStandard(8, SIZE - 8), true); // always dark
  return squares;
}

/** `DATA_PATH[n]` is the square that holds bit `n`: the standard's zigzag of two-wide columns. */
export const DATA_PATH: readonly number[] = (() => {
  const path: number[] = [];
  let upwards = true;
  for (let right = SIZE - 1; right > 0; right -= 2) {
    if (right === 6) right = 5; // skip the timing line
    for (let step = 0; step < SIZE; step++) {
      const row = upwards ? SIZE - 1 - step : step;
      for (const column of [right, right - 1]) {
        const square = fromStandard(column, row);
        if (!fixed.has(square)) path.push(square);
      }
    }
    upwards = !upwards;
  }
  return path;
})();

/** Draws a complete, valid symbol: 1 for a dark square, 0 for a light one. */
export function drawSymbol(codewords: Uint8Array, mask: number): Uint8Array {
  const modules = new Uint8Array(SIZE * SIZE);
  for (const [square, dark] of [...fixed, ...formatSquares(mask)]) modules[square] = Number(dark);
  DATA_PATH.forEach((square, bit) => {
    const [column, row] = [rowOf(square), SIZE - 1 - columnOf(square)]; // back to the standard's coordinates
    modules[square] = getBit(codewords, bit) ^ Number(MASKS[mask]!(column, row));
  });
  return modules;
}

/** Reads bit `n`, most significant first. Bits past the end are 0, as the standard asks. */
export const getBit = (bytes: Uint8Array, n: number): number => ((bytes[n >> 3] ?? 0) >> (7 - (n & 7))) & 1;

/** Multiplies two numbers in the field used by QR error correction, GF(256) with polynomial 0x11d. */
function multiply(a: number, b: number): number {
  let product = 0;
  for (let bit = 7; bit >= 0; bit--) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    product ^= ((b >>> bit) & 1) * a;
  }
  return product;
}

/** Coefficients of (x - 1)(x - 2)(x - 4)...(x - 2^25), without the leading 1. */
const GENERATOR = (() => {
  const coefficients = new Uint8Array(CHECK_BYTES);
  coefficients[CHECK_BYTES - 1] = 1;
  for (let i = 0, root = 1; i < CHECK_BYTES; i++, root = multiply(root, 2)) {
    for (let j = 0; j < CHECK_BYTES; j++) {
      coefficients[j] = multiply(coefficients[j]!, root) ^ (coefficients[j + 1] ?? 0);
    }
  }
  return coefficients;
})();

/** Returns the data followed by its Reed-Solomon check bytes. */
export function withCheckBytes(data: Uint8Array): Uint8Array {
  const check = new Uint8Array(CHECK_BYTES);
  for (const byte of data) {
    const factor = byte ^ check[0]!;
    check.copyWithin(0, 1);
    check[CHECK_BYTES - 1] = 0;
    if (factor !== 0) GENERATOR.forEach((coefficient, i) => (check[i]! ^= multiply(coefficient, factor)));
  }
  const codewords = new Uint8Array(DATA_BYTES + CHECK_BYTES);
  codewords.set(data);
  codewords.set(check, DATA_BYTES);
  return codewords;
}
