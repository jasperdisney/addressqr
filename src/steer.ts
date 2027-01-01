import { DATA_BYTES, DATA_PATH, getBit, withCheckBytes } from './qr.ts';
import { ADDRESS_BITS, TEXT_SQUARES } from './text.ts';

/**
 * How the text gets into the code without breaking it.
 *
 * An address fills 352 of the 864 data bits. Scanners ignore everything after its end marker, so
 * the other 512 bits are ours to choose. Flipping one of them flips its own square and about half
 * of the error correction squares, and the result is still a perfectly valid QR code.
 *
 * Gaussian elimination combines those 512 flips into two more useful sets:
 *
 * - one flip per text square, which changes that square and no other text square;
 * - the flips left over, which do not touch the text at all.
 *
 * So the text can always be drawn exactly, with nothing for the scanner to correct, and the flips
 * left over are used to tidy up the pattern around it.
 */
export interface Steering {
  /** `text[i]` changes `TEXT_SQUARES[i]` and no other text square. */
  readonly text: readonly Flip[];
  /** These change only the pattern. */
  readonly spare: readonly Flip[];
  /** Every two spare flips combined, for a more thorough search. */
  readonly sparePairs: readonly Flip[];
}

/** Squares that change color together. */
export type Flip = readonly number[];

/** The steering is the same for every address, so it is worked out once, on first use. */
let cached: Steering | undefined;
export const getSteering = (): Steering => (cached ??= computeSteering());

function computeSteering(): Steering {
  const flips: Uint8Array[] = [];
  for (let bit = ADDRESS_BITS; bit < DATA_BYTES * 8; bit++) {
    const data = new Uint8Array(DATA_BYTES);
    data[bit >> 3] = 0x80 >> (bit & 7);
    flips.push(withCheckBytes(data));
  }

  const bitOfSquare = new Map(DATA_PATH.map((square, bit) => [square, bit]));
  TEXT_SQUARES.forEach((square, i) => {
    const bit = bitOfSquare.get(square)!;
    // Move a flip that changes this square to position i, then remove the square from all others.
    const pivot = flips.findIndex((flip, row) => row >= i && getBit(flip, bit) === 1);
    [flips[i], flips[pivot]] = [flips[pivot]!, flips[i]!];
    flips.forEach((flip, row) => {
      if (row !== i && getBit(flip, bit) === 1) flips[row] = combine(flip, flips[i]!);
    });
  });

  const toSquares = (flip: Uint8Array): Flip => DATA_PATH.filter((_, bit) => getBit(flip, bit) === 1);
  const spare = flips.slice(TEXT_SQUARES.length);
  return {
    text: flips.slice(0, TEXT_SQUARES.length).map(toSquares),
    spare: spare.map(toSquares),
    sparePairs: spare.flatMap((a, i) => spare.slice(i + 1).map((b) => toSquares(combine(a, b)))),
  };
}

const combine = (a: Uint8Array, b: Uint8Array): Uint8Array => a.map((byte, i) => byte ^ b[i]!);
