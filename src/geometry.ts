/**
 * Everything in the picture is a line drawn with a round pen: letters, bars, dots and corner
 * squares. One unit is one QR square, and the center of square (x, y) is the point (x + 0.5, y + 0.5).
 */
export interface Stroke {
  /** An SVG path that uses only absolute `M`, `L` and `C` commands. */
  readonly path: string;
  /** Pen width. */
  readonly width: number;
}

export type Point = readonly [x: number, y: number];

/** Rounds away floating-point noise. A thousandth of a square is far below what anyone can see. */
export const tidy = (value: number): number => Math.round(value * 1000) / 1000;

/** Moves a path. Works on any path whose numbers all come in x, y pairs. */
export const translate = (path: string, dx: number, dy: number): string =>
  path.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${tidy(Number(x) + dx)} ${tidy(Number(y) + dy)}`);

/** Straight pieces per curve. More would not be visible even on a poster. */
const CURVE_STEPS = 12;

/** Turns a path into straight pieces, one list of points per `M`. */
export function flatten(path: string): Point[][] {
  const lines: Point[][] = [];
  for (const [, command, numbers] of path.matchAll(/([MLC])([^MLC]*)/g)) {
    const values = numbers!.trim().split(' ').map(Number);
    const points: Point[] = [];
    for (let i = 0; i < values.length; i += 2) points.push([values[i]!, values[i + 1]!]);

    const line = lines.at(-1);
    if (command === 'M' || line === undefined) {
      lines.push([points[0]!]);
    } else if (command === 'L') {
      line.push(points[0]!);
    } else {
      const start = line.at(-1)!;
      for (let step = 1; step <= CURVE_STEPS; step++) line.push(pointOnCurve(start, points, step / CURVE_STEPS));
    }
  }
  return lines;
}

/** A point on a cubic Bezier curve, with `t` running from 0 to 1. */
function pointOnCurve(start: Point, [control1, control2, end]: Point[], t: number): Point {
  const u = 1 - t;
  const blend = (axis: 0 | 1) =>
    u * u * u * start[axis] + 3 * u * u * t * control1![axis] + 3 * u * t * t * control2![axis] + t * t * t * end![axis];
  return [blend(0), blend(1)];
}

/** Distance from (x, y) to the straight piece between `a` and `b`. */
export function distanceToLine(x: number, y: number, a: Point, b: Point): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const along = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.max(0, Math.min(1, along));
  const [ex, ey] = [x - a[0] - t * dx, y - a[1] - t * dy];
  return Math.sqrt(ex * ex + ey * ey); // not Math.hypot: its last digit differs between engines
}
