import type { EncodedAddress } from './encode.ts';
import type { Stroke } from './geometry.ts';
import { drawPattern } from './pattern.ts';
import { SIZE } from './qr.ts';
import { drawText } from './text.ts';

/** White space on every side, in squares. The QR standard asks for 4, so it is part of the picture. */
export const MARGIN = 4;

/** Width and height of the whole picture, in squares. */
export const PICTURE_SIZE = SIZE + 2 * MARGIN;

/** The whole picture as pen strokes. Both `toSVG` and `toPNG` draw exactly this. */
export const drawShapes = ({ address, modules }: EncodedAddress): Stroke[] => [
  ...cornerSquare(3.5, 3.5),
  ...cornerSquare(33.5, 3.5),
  ...cornerSquare(33.5, 33.5),
  ...smallSquare(6.5, 30.5),
  ...drawPattern(modules),
  ...drawText(address),
];

/** One of the three big squares that scanners look for: a ring 7 squares wide around a solid 3x3. */
const cornerSquare = (x: number, y: number): Stroke[] => [
  { path: roundedSquare(x, y, 3, 1.47), width: 1 },
  { path: roundedSquare(x, y, 0.7, 0), width: 1.6 }, // the wide pen fills the middle
];

/** The small square that helps scanners correct for tilt: a ring 5 squares wide around a dot. */
const smallSquare = (x: number, y: number): Stroke[] => [
  { path: `${roundedSquare(x, y, 2, 1.05)} M${x} ${y} L${x} ${y}`, width: 0.86 },
];

/** A closed square path around (x, y). `half` is the distance from the center to each side. */
function roundedSquare(x: number, y: number, half: number, radius: number): string {
  const CIRCLE = 0.5523; // makes a Bezier curve follow a quarter circle
  const flat = half - radius;
  const bend = flat + radius * CIRCLE;
  const p = (dx: number, dy: number) => `${+(x + dx).toFixed(3)} ${+(y + dy).toFixed(3)}`;
  if (radius === 0) return `M${p(-half, -half)} L${p(half, -half)} L${p(half, half)} L${p(-half, half)} L${p(-half, -half)}`;
  return [
    `M${p(-flat, -half)} L${p(flat, -half)} C${p(bend, -half)} ${p(half, -bend)} ${p(half, -flat)}`,
    `L${p(half, flat)} C${p(half, bend)} ${p(bend, half)} ${p(flat, half)}`,
    `L${p(-flat, half)} C${p(-bend, half)} ${p(-half, bend)} ${p(-half, flat)}`,
    `L${p(-half, -flat)} C${p(-half, -bend)} ${p(-bend, -half)} ${p(-flat, -half)}`,
  ].join(' ');
}
