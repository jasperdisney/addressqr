import { SIZE } from './qr.ts';

/** Pixels as red, green, blue and alpha, from 0 to 255, row by row. The `ImageData` of a canvas fits. */
export interface PixelImage {
  readonly data: ArrayLike<number>;
  readonly width: number;
  readonly height: number;
}

/** A point in an image, in pixels from its top left corner. */
export interface ImagePoint {
  readonly x: number;
  readonly y: number;
}

/** The four corners of a code in an image, clockwise as seen on screen. */
export type Corners = readonly [ImagePoint, ImagePoint, ImagePoint, ImagePoint];

/** Cells along each side of a square, in the grid that photos and pictures are compared on. */
export const CELLS = 6;
/** Cells along each side of the code. */
export const GRID = SIZE * CELLS;

/** Smallest number of pixels per square that still shows the letters. */
const MIN_PIXELS = 3;
/** Most pixels to read along each side of a cell. Enough for a code 5000 pixels wide. */
const MAX_STEPS = 24;

const sides = (corners: readonly ImagePoint[]): number[] =>
  corners.map(({ x, y }, i) => Math.hypot(corners[(i + 1) % 4]!.x - x, corners[(i + 1) % 4]!.y - y));

/** Puts four corners in clockwise order. Returns nothing if they cannot be the corners of a readable code. */
export function toCorners(points: readonly ImagePoint[]): Corners | undefined {
  // At every corner, which way does the outline turn? For a real code it is the same way four times.
  const turns = points.map((b, i) => {
    const [a, c] = [points[(i + 3) % 4]!, points[(i + 1) % 4]!];
    return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  });
  if (!(Math.min(...sides(points)) >= SIZE * MIN_PIXELS)) return undefined; // also if a number is missing
  if (turns.every((turn) => turn > 0)) return points as unknown as Corners;
  if (turns.every((turn) => turn < 0)) return points.toReversed() as unknown as Corners;
  return undefined;
}

/**
 * Returns a function from a flat square to the image, the way a camera sees it: (0, 0) lands on
 * the first corner, (1, 0) on the second, (1, 1) on the third and (0, 1) on the fourth.
 */
export function perspective([a, b, c, d]: Corners): (u: number, v: number) => ImagePoint {
  const [bcx, bcy, dcx, dcy] = [b.x - c.x, b.y - c.y, d.x - c.x, d.y - c.y];
  const [sx, sy] = [a.x - b.x + c.x - d.x, a.y - b.y + c.y - d.y];
  const divisor = bcx * dcy - dcx * bcy;
  const g = (sx * dcy - dcx * sy) / divisor;
  const h = (bcx * sy - sx * bcy) / divisor;
  return (u, v) => {
    const depth = g * u + h * v + 1;
    return {
      x: (a.x + (b.x - a.x + g * b.x) * u + (d.x - a.x + h * d.x) * v) / depth,
      y: (a.y + (b.y - a.y + g * b.y) * u + (d.y - a.y + h * d.y) * v) / depth,
    };
  };
}

/** Brightness at any point of an image, from 0 to 1, blended from the four pixels around it. */
export function brightnessAt({ data, width, height }: PixelImage, { x, y }: ImagePoint): number {
  const [insideX, insideY] = [Math.max(0, Math.min(width - 1, x - 0.5)), Math.max(0, Math.min(height - 1, y - 0.5))];
  const [left, top] = [Math.floor(insideX), Math.floor(insideY)];
  const [right, bottom] = [Math.min(width - 1, left + 1), Math.min(height - 1, top + 1)];
  const [toRight, toBottom] = [insideX - left, insideY - top];
  const sum = (column: number, row: number): number => {
    const i = (row * width + column) * 4;
    return data[i]! + data[i + 1]! + data[i + 2]!;
  };
  const upper = sum(left, top) * (1 - toRight) + sum(right, top) * toRight;
  const lower = sum(left, bottom) * (1 - toRight) + sum(right, bottom) * toRight;
  return (upper * (1 - toBottom) + lower * toBottom) / 765;
}

/** How much light a pixel value stands for. Images store roughly the square root of it. */
export const GAMMA = 2.2;
const LIGHT = Float32Array.from({ length: 256 }, (_, value) => (value / 255) ** GAMMA);

/**
 * Cuts the code out of the image and pulls it straight. Returns the light in every cell of the
 * grid, from 0 to 1, for red, green and blue separately.
 *
 * It reads every pixel of the code, so nothing can hide between the points it looks at, however
 * large the image. If any of them is missing or transparent, it returns nothing.
 */
export function pullStraight(image: PixelImage, corners: Corners): readonly [Float32Array, Float32Array, Float32Array] | undefined {
  const { data, width, height } = image;
  const steps = Math.ceil(Math.max(...sides(corners)) / GRID);
  if (!(steps <= MAX_STEPS)) return undefined;

  const channels = [new Float32Array(GRID * GRID), new Float32Array(GRID * GRID), new Float32Array(GRID * GRID)] as const;
  const toImage = perspective(corners);
  const fine = GRID * steps;
  for (let row = 0; row < fine; row++) {
    for (let column = 0; column < fine; column++) {
      const point = toImage((column + 0.5) / fine, (row + 0.5) / fine);
      const [x, y] = [point.x - 0.5, point.y - 0.5];
      const [left, top] = [Math.floor(x), Math.floor(y)];
      if (!(left >= 0 && top >= 0 && left + 1 < width && top + 1 < height)) return undefined;

      const cell = Math.floor(row / steps) * GRID + Math.floor(column / steps);
      const [toRight, toBottom] = [x - left, y - top];
      for (const [dx, dy, part] of [
        [0, 0, (1 - toRight) * (1 - toBottom)],
        [1, 0, toRight * (1 - toBottom)],
        [0, 1, (1 - toRight) * toBottom],
        [1, 1, toRight * toBottom],
      ] as const) {
        const i = ((top + dy) * width + left + dx) * 4;
        if (data[i + 3] !== 255) return undefined;
        const weight = part / (steps * steps);
        channels[0][cell]! += LIGHT[data[i]!]! * weight;
        channels[1][cell]! += LIGHT[data[i + 1]!]! * weight;
        channels[2][cell]! += LIGHT[data[i + 2]!]! * weight;
      }
    }
  }
  return channels;
}
