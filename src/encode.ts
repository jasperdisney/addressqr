import { checksumAddress } from './address.ts';
import { untidiness } from './pattern.ts';
import { DATA_BYTES, drawSymbol, MASK_COUNT, SIZE, withCheckBytes } from './qr.ts';
import { getSteering, type Flip } from './steer.ts';
import { TEXT_SQUARES, textColors } from './text.ts';

/** An address turned into a QR code, before any drawing. */
export interface EncodedAddress {
  /** The address with its official capitalization. This is exactly what a scanner reads. */
  readonly address: string;
  /** Squares along each side, always 37. The white margin is not included. */
  readonly size: number;
  /** One entry per square, row by row from the top left: 1 is dark, 0 is light. */
  readonly modules: Uint8Array;
}

/**
 * Turns an address into a standard QR code (version 5-L) whose squares spell out both ends of it.
 * The same address always gives the same squares.
 *
 * @throws {InvalidAddressError} if the address is malformed or its checksum is wrong.
 */
export function encode(address: string): EncodedAddress {
  const checksummed = checksumAddress(address);
  const codewords = withCheckBytes(addressData(checksummed));
  const wanted = textColors(checksummed);
  const steering = getSteering();

  let best: { modules: Uint8Array; score: number } | undefined;
  for (let mask = 0; mask < MASK_COUNT; mask++) {
    const modules = drawSymbol(codewords, mask);
    TEXT_SQUARES.forEach((square, i) => {
      if (modules[square] !== wanted[i]) apply(steering.text[i]!, modules);
    });
    const score = tidyUp(modules, steering.spare);
    if (best === undefined || score < best.score) best = { modules, score };
  }
  const { modules } = best!;
  tidyUp(modules, [...steering.spare, ...steering.sparePairs]);
  return { address: checksummed, size: SIZE, modules };
}

/** The data part of the code: byte mode, length, address, end marker, then the standard's padding. */
function addressData(address: string): Uint8Array {
  const text = new TextEncoder().encode(address);
  const data = Uint8Array.from({ length: DATA_BYTES }, (_, i) => ((i - text.length) % 2 === 0 ? 0xec : 0x11));
  // The mode takes 4 bits, so everything after it sits half a byte off: 4 | length | text | 0.
  const bytes = [text.length, ...text];
  data[0] = 0b0100_0000 | (bytes[0]! >> 4);
  bytes.forEach((byte, i) => (data[i + 1] = ((byte & 15) << 4) | ((bytes[i + 1] ?? 0) >> 4)));
  return data;
}

function apply(flip: Flip, modules: Uint8Array): void {
  for (const square of flip) modules[square]! ^= 1;
}

/** Keeps every flip that makes the pattern tidier, until none does. Returns the final score. */
function tidyUp(modules: Uint8Array, flips: readonly Flip[]): number {
  let score = untidiness(modules);
  for (let improved = true; improved; ) {
    improved = false;
    for (const flip of flips) {
      apply(flip, modules);
      const newScore = untidiness(modules);
      if (newScore < score) {
        score = newScore;
        improved = true;
      } else {
        apply(flip, modules); // undo
      }
    }
  }
  return score;
}
