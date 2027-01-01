import { advance, ELLIPSIS, FONT, nudge } from './font.ts';
import { distanceToLine, flatten, translate, type Stroke } from './geometry.ts';
import { at, columnOf, DATA_PATH, rowOf } from './qr.ts';

/** Characters shown from each end of the address. */
const SHOWN = 8;
/** Letters are set in groups of four, like the digits on a bank card. */
const GROUP = 4;
/** Squares from the last letter of a group to the first letter of the next. */
const GROUP_ADVANCE = 4;

/** Position of the text, in squares. */
const LEFT = 0.5;
const FIRST_LINE = 10.5;
const SECOND_LINE = 17.5;
/** Start of the last character that fits on a line. */
const LAST_COLUMN = 26;

/** Bits the scanner reads: 4 for the mode, 8 for the length, 42 characters, 4 for the end marker. */
export const ADDRESS_BITS = 4 + 8 + 42 * 8 + 4;

/**
 * The squares under and around the text, in the order their bits are stored. They have to match the
 * lettering exactly. Squares that carry the address itself are left out, because they cannot change.
 */
export const TEXT_SQUARES: readonly number[] = (() => {
  const area = new Set<number>();
  for (let y = 9; y <= 23; y++) for (let x = 0; x <= 29; x++) area.add(at(x, y));
  for (let x = 8; x <= 27; x++) area.add(at(x, 8));
  return DATA_PATH.filter((square, bit) => bit >= ADDRESS_BITS && area.has(square));
})();

/** The lettering for an address: `d8dA 6BF2 ···` above `··· 7aA9 6045`. */
export function drawText(address: string): Stroke[] {
  const first = setLine(address.slice(2, 2 + SHOWN));
  const last = setLine(address.slice(-SHOWN));
  const alignRight = LAST_COLUMN - last.end;
  return [
    ...first.letters.flatMap(({ letter, x }) => place(FONT[letter]!, x, FIRST_LINE)),
    ...place([ELLIPSIS], LAST_COLUMN, FIRST_LINE),
    ...place([ELLIPSIS], 0, SECOND_LINE),
    ...last.letters.flatMap(({ letter, x }) => place(FONT[letter]!, alignRight + x, SECOND_LINE)),
  ];
}

const place = (strokes: readonly Stroke[], x: number, y: number): Stroke[] =>
  strokes.map(({ path, width }) => ({ path: translate(path, LEFT + x, y), width }));

/** Gives every character its place on the line. `end` is where the last one starts. */
function setLine(text: string): { letters: { letter: string; x: number }[]; end: number } {
  let end = 0;
  const letters = Array.from(text, (letter, i) => {
    const previous = i % GROUP === 0 ? '' : text[i - 1]!;
    const next = i % GROUP === GROUP - 1 ? '' : (text[i + 1] ?? '');
    if (i > 0) end += previous === '' ? GROUP_ADVANCE : advance(previous, letter);
    return { letter, x: end + nudge(previous, letter, next) };
  });
  return { letters, end };
}

/** Decides for every text square whether it is dark: it is if its center lies inside a letter. */
export function textColors(address: string): Uint8Array {
  const lines = drawText(address).flatMap(({ path, width }) => flatten(path).map((points) => ({ points, width })));
  return Uint8Array.from(TEXT_SQUARES, (square) => {
    const [x, y] = [columnOf(square) + 0.5, rowOf(square) + 0.5];
    const isInside = lines.some(({ points, width }) =>
      points.some((end, i) => i > 0 && distanceToLine(x, y, points[i - 1]!, end) <= width / 2),
    );
    return Number(isInside);
  });
}
