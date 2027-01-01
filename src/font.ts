import { flatten, tidy, type Stroke } from './geometry.ts';

/**
 * The lettering: 22 hand-drawn characters, one shape for each.
 *
 * A character is 2 squares wide and 5 tall, measured between pen centers, and whole numbers are
 * the centers of QR squares. That is the trick that keeps the text scannable: strokes run through
 * the centers or stay well clear of them, because the center is where a scanner decides whether a
 * square is dark. When editing a shape, keep its edges away from whole-number points
 * (`npm test` checks this).
 */
const REGULAR = 0.82;
const THIN = 0.68;
const NARROW_TIP = 0.62;

const regular = (path: string): Stroke => ({ path, width: REGULAR });
const thin = (path: string): Stroke => ({ path, width: THIN });

/** A line that gets thinner towards its end, built from short pieces. */
function tapered(path: string): Stroke[] {
  const [points] = flatten(path);
  return points!.slice(1).map((end, i) => {
    const start = points![i]!;
    return {
      path: `M${tidy(start[0])} ${tidy(start[1])} L${tidy(end[0])} ${tidy(end[1])}`,
      width: tidy(REGULAR + ((NARROW_TIP - REGULAR) * (i + 1)) / (points!.length - 1)),
    };
  });
}

const BOWL_LEFT = 'M1.93 2.5 C1.74 2.15 1.42 2 1.02 2 C0.49 2 0.07 2.67 0.07 3.5 C0.07 4.33 0.49 5 1.02 5 C1.42 5 1.74 4.85 1.93 4.5';
const BOWL_RIGHT = 'M0.07 2.5 C0.26 2.15 0.58 2 0.98 2 C1.51 2 1.93 2.67 1.93 3.5 C1.93 4.33 1.51 5 0.98 5 C0.58 5 0.26 4.85 0.07 4.5';

export const FONT: Readonly<Record<string, readonly Stroke[]>> = {
  0: [
    regular('M0.07 1.5 C0.07 0.67 0.49 0 1 0 C1.51 0 1.93 0.67 1.93 1.5 L1.93 3.5 C1.93 4.33 1.51 5 1 5 C0.49 5 0.07 4.33 0.07 3.5 L0.07 1.5'),
    thin('M1 2.45 L1 2.55'),
  ],
  1: [regular('M0 1.08 L1 0 L1 5 M0 5 L2.02 5')],
  2: [regular('M0.07 1.2 C0.18 0.5 0.53 0 1 0 C1.51 0 1.93 0.6 1.93 1.4 C1.93 2.9 0.07 3.2 0.07 5 L2.02 5')],
  3: [regular('M0 0 L0.81 0 C1.37 0 1.82 0.4 1.82 0.95 C1.82 1.5 1.28 2 0.81 2 L0.91 2 C1.42 2 1.93 2.85 1.93 3.6 C1.93 4.4 1.51 5 1 5 L0 5')],
  4: [regular('M1.93 5 L1.93 0 L0.35 1.7 C0.16 1.9 0.07 2.1 0.07 2.4 L0.07 3 L1.93 3')],
  5: [regular('M2.02 0 L0.07 0 L0.07 2 L0.91 2 C1.42 2 1.93 2.85 1.93 3.6 C1.93 4.4 1.51 5 1 5 L0 5')],
  6: [regular('M2 0 L1 0 C0.49 0 0.07 0.67 0.07 1.5 L0.07 3.5 C0.07 2.67 0.49 2 1 2 C1.51 2 1.93 2.67 1.93 3.5 C1.93 4.33 1.51 5 1 5 C0.49 5 0.07 4.33 0.07 3.5')],
  7: [regular('M0 0 L1.93 0 C1.93 1.35 1 1.7 1 2.9 L1 5')],
  8: [regular('M1 2 C0.63 2 0.22 1.5 0.22 0.95 C0.22 0.42 0.53 0 1 0 C1.47 0 1.78 0.42 1.78 0.95 C1.78 1.5 1.37 2 1 2 C0.63 2 0.07 2.85 0.07 3.6 C0.07 4.4 0.49 5 1 5 C1.51 5 1.93 4.4 1.93 3.6 C1.93 2.85 1.37 2 1 2')],
  9: [regular('M0 5 L1 5 C1.51 5 1.93 4.33 1.93 3.5 L1.93 1.5 C1.93 0.67 1.51 0 1 0 C0.49 0 0.07 0.67 0.07 1.5 C0.07 2.33 0.49 3 1 3 C1.51 3 1.93 2.33 1.93 1.5')],
  A: [regular('M0.07 5 L0.07 1.5 C0.07 0.67 0.49 0 1 0 C1.51 0 1.93 0.67 1.93 1.5 L1.93 5 M0.07 3 L1.93 3')],
  B: [regular('M0.07 0 L0.07 5 L1 5 C1.51 5 1.93 4.4 1.93 3.6 C1.93 2.85 1.42 2 0.91 2 L0.07 2 M0.07 0 L0.81 0 C1.37 0 1.82 0.4 1.82 0.95 C1.82 1.5 1.28 2 0.81 2')],
  C: [regular('M1.93 1.15 C1.84 0.45 1.47 0 1 0 C0.49 0 0.07 0.67 0.07 1.5 L0.07 3.5 C0.07 4.33 0.49 5 1 5 C1.47 5 1.84 4.55 1.93 3.85')],
  D: [regular('M0.07 0 L0.53 0 C1.47 0 1.93 0.7 1.93 1.7 L1.93 3.3 C1.93 4.3 1.47 5 0.53 5 L0.07 5 L0.07 0')],
  E: [regular('M2.02 0 L0.07 0 L0.07 5 L2.02 5 M0.07 2 L1.28 2')],
  F: [regular('M2.02 0 L0.07 0 L0.07 5 M0.07 2 L1.28 2')],
  a: [regular(`${BOWL_LEFT} M1.93 2 L1.93 5`)],
  b: [regular(`${BOWL_RIGHT} M0.07 0 L0.07 5`)],
  c: [
    regular('M1 2 C0.49 2 0.07 2.67 0.07 3.5 C0.07 4.33 0.49 5 1 5'),
    ...tapered('M1 2 C1.37 2 1.67 2.12 1.93 2.5'),
    ...tapered('M1 5 C1.37 5 1.67 4.88 1.93 4.5'),
  ],
  d: [regular(`${BOWL_LEFT} M1.93 0 L1.93 5`)],
  e: [
    regular('M1.93 3.5 C1.93 2.67 1.51 2 1 2 C0.49 2 0.07 2.67 0.07 3.5 C0.07 4.33 0.49 5 1 5 C1.19 5 1.34 4.93 1.48 4.8'),
    thin('M0.07 3.5 L1.86 3.5'),
  ],
  f: [regular('M2.02 0 L1.47 0 C1.19 0 1 0.2 1 0.5 L1 5 M0 2 L2 2')],
};

/** The three dots that stand for the hidden middle of the address. */
export const ELLIPSIS: Stroke = { path: 'M0 3 L0 3 M1 3 L1 3 M2 3 L2 3', width: 0.8 };

/** From the start of one character to the start of the next: 2 squares of letter, 1 of space. */
const ADVANCE = 3;

/** Pairs that fit into each other, like 7a. Equal spacing would leave a hole between them. */
const INTERLOCKING = new Set(['14', '7a', '7c', '7d', '7e', 'Fa', 'Fc', 'Fd', 'Fe', 'a7', 'b7', 'c7', 'e7']);

/** Squares from the start of `left` to the start of `right`. */
export const advance = (left: string, right: string): number => (INTERLOCKING.has(left + right) ? ADVANCE - 1 : ADVANCE);

/** E and F are open on the right, so they lean towards these letters. */
const LEANS_TOWARDS: Record<string, string> = { E: '0468Cacdef', F: '0124689ACf' };

/** Fine-tunes the position of `letter`, in squares. Larger shifts would make small codes harder to scan. */
export function nudge(previous: string, letter: string, next: string): number {
  if (next !== '' && LEANS_TOWARDS[letter]?.includes(next)) return 0.16;
  // A 7 makes room for the letter tucked under it, unless the one before is already close.
  if (letter === '7' && INTERLOCKING.has(letter + next) && !'4567EFabcdef'.includes(previous || ' ')) return -0.1;
  return 0;
}
