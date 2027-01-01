import { InvalidAddressError } from './address.ts';
import { encode, type EncodedAddress } from './encode.ts';
import { brightnessAt, CELLS, GAMMA, GRID, perspective, pullStraight, toCorners, type Corners, type ImagePoint, type PixelImage } from './photo.ts';
import { at, columnOf, isCorner, rowOf, SIZE } from './qr.ts';
import { rasterize } from './raster.ts';
import { drawShapes, MARGIN, PICTURE_SIZE } from './shapes.ts';
import { TEXT_SQUARES } from './text.ts';

/**
 * Tells codes that show the letters of the address they contain from codes that do not.
 *
 * Every address has exactly one correct picture. So this draws that picture again, lays it over
 * the image, gives it the same blur, and looks for differences in the text.
 *
 * The rule that matters most: a fake must never pass as genuine. Whenever there is doubt, the
 * answer is `unknown`, even though that sometimes happens to an honest code.
 */

/**
 * - `genuine`: the code shows the letters of the address it contains.
 * - `fake`: the code shows the letters of another address.
 * - `unknown`: anything else, such as an ordinary QR code or an unclear image.
 */
export type Verdict = 'genuine' | 'fake' | 'unknown';

/**
 * How much the text of a genuine code may differ from the correct picture, where 1 is the
 * difference between black and white. Differences are averaged over every text square, and over
 * every ninth of one. The ninths catch letters that were reshaped by moving ink around inside a
 * square. In tests, honest codes stayed below 0.09 and 0.18, and reshaped letters went above 0.25.
 */
const MAX_SQUARE_DIFFERENCE = 0.09;
const MAX_NINTH_DIFFERENCE = 0.2;

/** The ink must reflect less than this share of the light that the paper does, in every color. */
const MAX_INK = 0.5;

/** Text squares that must have the opposite color before a code is called fake. */
const FAKE_FROM = 20;

/**
 * Checks that a scanned code shows the letters of the address it contains.
 *
 * @param address What the scanner read.
 * @param image The image it was read from.
 * @param corners The four outer corners of the code in that image, in order around it. Most
 *   scanners report them. They may be off by about one square.
 * @throws {RangeError} if there are not exactly four corners.
 */
export function verify(address: string, image: PixelImage, corners: readonly ImagePoint[]): Verdict {
  if (corners.length !== 4) throw new RangeError(`Expected 4 corners, got ${corners.length}`);
  const code = tryEncode(address);
  const start = toCorners(corners);
  if (code === undefined || start === undefined) return 'unknown';

  const picture = drawPicture(code);
  const photo = pullStraight(image, align(image, start, picture));
  if (photo === undefined) return 'unknown';

  const darkness = judgeSquares(photo);
  const isWrong = (square: number): boolean => Math.abs(darkness[square]! - code.modules[square]!) > 0.5;
  if (share(CORNER_SQUARES, isWrong) > 0.2) return 'unknown'; // the code is not where it should be

  if (TEXT_SQUARES.filter(isWrong).length >= FAKE_FROM) {
    const isDark = (square: number): boolean => darkness[square]! > 0.5;
    return share(BLANK_SQUARES, isDark) < 0.1 ? 'fake' : 'unknown';
  }
  return showsSameText(photo, picture) ? 'genuine' : 'unknown';
}

function tryEncode(address: string): EncodedAddress | undefined {
  try {
    return encode(address);
  } catch (error) {
    if (error instanceof InvalidAddressError) return undefined; // some other kind of QR code
    throw error;
  }
}

const share = (squares: readonly number[], test: (square: number) => boolean): number =>
  squares.filter(test).length / squares.length;

const ALL_SQUARES = Array.from({ length: SIZE * SIZE }, (_, square) => square);

/** The corner squares look the same in every code. */
const CORNER_SQUARES = ALL_SQUARES.filter(isCorner);

/** The rows above, between and below the text are always blank. In an ordinary QR code half of them is dark. */
const BLANK_SQUARES = TEXT_SQUARES.filter((square) => [9, 16, 23].includes(rowOf(square)));

// ---------- the correct picture ----------

/** How dark every cell of the correct picture is, from 0 to 1. Unlike a photo it includes the margin. */
type Picture = Float32Array;
const PICTURE_GRID = PICTURE_SIZE * CELLS;

const drawPicture = (code: EncodedAddress): Picture => rasterize(drawShapes(code), PICTURE_GRID);

/** The cell of the picture at a column and row of the photo's grid. */
const pictureCell = (column: number, row: number): number => (row + MARGIN * CELLS) * PICTURE_GRID + column + MARGIN * CELLS;

/** Blurs the picture. `radius` is the standard deviation, in squares. */
function blur(picture: Picture, radius: number): Picture {
  const deviation = radius * CELLS;
  const reach = Math.ceil(3 * deviation);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * deviation ** 2)));
  const total = weights.reduce((sum, weight) => sum + weight);
  const blurAlong = (from: Picture, step: number): Picture =>
    from.map((_, i) => {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += weights[k + reach]! * (from[i + k * step] ?? 0);
      return sum / total;
    });
  return blurAlong(blurAlong(picture, 1), PICTURE_GRID);
}

// ---------- finding the code in the image ----------

interface GridCell {
  readonly column: number;
  readonly row: number;
}
const ALL_CELLS: readonly GridCell[] = Array.from({ length: GRID * GRID }, (_, i) => ({ column: i % GRID, row: Math.floor(i / GRID) }));

/** Steps to move the corners by, in squares: first to find the code, then to line it up exactly. */
const FIND_STEPS = [0.8, 0.4, 0.2];
const ALIGN_STEPS = [0.1, 0.05, 0.02, 0.01];
/** How often to repeat a step. The limit keeps odd images from taking forever. */
const MAX_ROUNDS = 12;

/**
 * Scanners report corners that can be off by a whole square, and do not say which way up the code
 * is. This moves the corners in ever smaller steps, as long as the image fits the picture better.
 */
function align(image: PixelImage, corners: Corners, picture: Picture): Corners {
  const soft = blur(picture, 0.2);
  // Four cells of every square are enough to find the code.
  const inside = ALL_CELLS.filter(({ column, row }) => (column % CELLS) % 3 === 1 && (row % CELLS) % 3 === 1);
  // The edges of lines show best whether it is off by a little.
  const edges = ALL_CELLS.filter(({ column, row }) => Math.abs(soft[pictureCell(column, row)]! - 0.5) < 0.25).filter((_, i) => i % 3 === 0);

  const [a, b, c, d] = corners;
  const turns: Corners[] = [[a, b, c, d], [b, c, d, a], [c, d, a, b], [d, a, b, c]];
  const fit = measureFit(image, soft, inside);
  const found = moveCorners(turns.reduce((one, other) => (fit(other) > fit(one) ? other : one)), fit, FIND_STEPS);
  return moveCorners(found, measureFit(image, soft, edges), ALIGN_STEPS);
}

/** Returns a function that tells how well light and dark in the image match the picture, whatever the exposure. */
function measureFit(image: PixelImage, picture: Picture, cells: readonly GridCell[]): (corners: Corners) => number {
  const expected = cells.map(({ column, row }) => picture[pictureCell(column, row)]!);
  const average = expected.reduce((sum, value) => sum + value) / expected.length;
  return (corners) => {
    const toImage = perspective(corners);
    let [match, sum, squares] = [0, 0, 0];
    cells.forEach(({ column, row }, i) => {
      const value = brightnessAt(image, toImage((column + 0.5) / GRID, (row + 0.5) / GRID));
      match += (average - expected[i]!) * value;
      sum += value;
      squares += value * value;
    });
    const contrast = Math.sqrt(squares - (sum * sum) / cells.length);
    return contrast > 0 ? match / contrast : 0;
  };
}

/** Moves one corner at a time, and keeps every move that improves the fit. */
function moveCorners(start: Corners, fit: (corners: Corners) => number, steps: readonly number[]): Corners {
  let best = start;
  let bestFit = fit(best);
  const squareWidth = Math.hypot(start[1].x - start[0].x, start[1].y - start[0].y) / SIZE;
  for (const step of steps.map((squares) => squares * squareWidth)) {
    for (let round = 0, improved = true; improved && round < MAX_ROUNDS; round++) {
      improved = false;
      for (let moved = 0; moved < 4; moved++) {
        for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
          const candidate = best.map((point, i) => (i === moved ? { x: point.x + dx, y: point.y + dy } : point)) as unknown as Corners;
          const candidateFit = fit(candidate);
          if (candidateFit > bestFit) [best, bestFit, improved] = [candidate, candidateFit, true];
        }
      }
    }
  }
  return best;
}

// ---------- a first look: which squares are dark? ----------

type Photo = readonly [Float32Array, Float32Array, Float32Array];

/** How far around a square to look when judging how dark it is. */
const NEARBY = 4;

/** Judges every square from 0, as light as the lightest square nearby, to 1, as dark as the darkest. */
function judgeSquares([red, green, blue]: Photo): Float32Array {
  const light = Float32Array.from(ALL_SQUARES, (square) => {
    let sum = 0;
    for (let row = 1; row < CELLS - 1; row++) {
      for (let column = 1; column < CELLS - 1; column++) {
        const cell = (rowOf(square) * CELLS + row) * GRID + columnOf(square) * CELLS + column;
        sum += red[cell]! + green[cell]! + blue[cell]!;
      }
    }
    return sum ** (1 / GAMMA);
  });

  return light.map((value, square) => {
    // Comparing with the squares nearby, and not with the whole code, keeps shadows from mattering.
    const [x, y] = [columnOf(square), rowOf(square)];
    let [darkest, lightest] = [Infinity, -Infinity];
    for (let row = Math.max(0, y - NEARBY); row <= Math.min(SIZE - 1, y + NEARBY); row++) {
      for (let column = Math.max(0, x - NEARBY); column <= Math.min(SIZE - 1, x + NEARBY); column++) {
        const nearby = light[at(column, row)]!;
        darkest = Math.min(darkest, nearby);
        lightest = Math.max(lightest, nearby);
      }
    }
    return darkest === lightest ? 0 : (lightest - value) / (lightest - darkest);
  });
}

// ---------- a close look: is the text exactly right? ----------

/** A ninth of a square is a block of `SIDE` by `SIDE` cells. */
const SIDE = CELLS / 3;
const PER_NINTH = SIDE * SIDE;
const PER_SQUARE = CELLS * CELLS;

/** Every cell of every text square, ninth by ninth. */
const TEXT_CELLS: readonly GridCell[] = TEXT_SQUARES.flatMap((square) =>
  Array.from({ length: PER_SQUARE }, (_, i) => {
    const [ninth, inside] = [Math.floor(i / PER_NINTH), i % PER_NINTH];
    return {
      column: columnOf(square) * CELLS + (ninth % 3) * SIDE + (inside % SIDE),
      row: rowOf(square) * CELLS + Math.floor(ninth / 3) * SIDE + Math.floor(inside / SIDE),
    };
  }),
);
const IN_PHOTO = TEXT_CELLS.map(({ column, row }) => row * GRID + column);
const IN_PICTURE = TEXT_CELLS.map(({ column, row }) => pictureCell(column, row));

/** For every text square, the text squares up to five away, by their place in `TEXT_SQUARES`. */
const TEXT_NEARBY = TEXT_SQUARES.map((square) =>
  TEXT_SQUARES.flatMap((other, i) =>
    Math.abs(columnOf(other) - columnOf(square)) <= 5 && Math.abs(rowOf(other) - rowOf(square)) <= 5 ? [i] : [],
  ),
);

/** Blurs to try, in squares. */
const BLURS = [0.12, 0.2, 0.28, 0.36, 0.45, 0.55];

/** Compares the text in a photo with the text in the picture. */
function showsSameText(photo: Photo, picture: Picture): boolean {
  const expectations = [picture, ...BLURS.map((radius) => blur(picture, radius))].map((blurred) => Float32Array.from(IN_PICTURE, (cell) => blurred[cell]!));
  const [red, green, blue] = photo.map((channel) => Float32Array.from(IN_PHOTO, (cell) => channel[cell]!)) as [Float32Array, Float32Array, Float32Array];
  const gray = red.map((value, i) => (value + green[i]! + blue[i]!) / 3);

  // A lens blurs light, but software that resizes an image blurs the stored values. Find out which
  // of the two, and how much blur, explains the photo best.
  let best = { misfit: Infinity, power: 1, expected: expectations[0]! };
  for (const power of [1, 1 / GAMMA]) {
    const seen = gray.map((light) => light ** power);
    for (const expected of expectations) {
      const { misfit } = compare(seen, expected);
      if (misfit < best.misfit) best = { misfit, power, expected };
    }
  }

  // Every color has to match by itself. Added up, a bright green line would look as dark as a gray one.
  return [red, green, blue].every((channel) => {
    const { square, ninth } = compare(channel.map((light) => light ** best.power), best.expected);
    return square <= MAX_SQUARE_DIFFERENCE && ninth <= MAX_NINTH_DIFFERENCE;
  });
}

/**
 * Compares light in the photo with darkness in the picture. The two are linked by a straight line,
 * `light = paper - contrast * darkness`, which is fitted again around every square because light is
 * never perfectly even. Returns the largest difference of a square and of a ninth of one.
 */
function compare(seen: Float32Array, expected: Float32Array): { misfit: number; square: number; ninth: number } {
  const sums = TEXT_SQUARES.map((_, i) => {
    let [x, y, xx, xy] = [0, 0, 0, 0];
    for (let cell = i * PER_SQUARE; cell < (i + 1) * PER_SQUARE; cell++) {
      x += expected[cell]!;
      y += seen[cell]!;
      xx += expected[cell]! ** 2;
      xy += expected[cell]! * seen[cell]!;
    }
    return { x, y, xx, xy };
  });

  const result = { misfit: 0, square: 0, ninth: 0 };
  for (let i = 0; i < TEXT_SQUARES.length; i++) {
    let [x, y, xx, xy] = [0, 0, 0, 0];
    for (const nearby of TEXT_NEARBY[i]!) {
      const other = sums[nearby]!;
      x += other.x;
      y += other.y;
      xx += other.xx;
      xy += other.xy;
    }
    const count = TEXT_NEARBY[i]!.length * PER_SQUARE;
    const contrast = (x * y - count * xy) / (count * xx - x * x);
    const paper = (y + contrast * x) / count;
    if (!(contrast > paper * (1 - MAX_INK))) return { misfit: Infinity, square: Infinity, ninth: Infinity };

    let whole = 0;
    for (let start = i * PER_SQUARE; start < (i + 1) * PER_SQUARE; start += PER_NINTH) {
      let part = 0;
      for (let cell = start; cell < start + PER_NINTH; cell++) part += (paper - seen[cell]!) / contrast - expected[cell]!;
      result.ninth = Math.max(result.ninth, Math.abs(part / PER_NINTH));
      whole += part;
    }
    result.square = Math.max(result.square, Math.abs(whole / PER_SQUARE));
    result.misfit += (whole / PER_SQUARE) ** 2;
  }
  return result;
}
