import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checksumAddress, encode, verify, type ImagePoint, type PixelImage } from '../src/index.ts';
import { isCorner } from '../src/qr.ts';
import { getSteering } from '../src/steer.ts';
import { TEXT_SQUARES, textColors } from '../src/text.ts';
import { sampleAddresses, VITALIK } from './helpers/addresses.ts';
import { decode } from './helpers/decode.ts';
import { blur, cornersIn, drawCode, drawSquares, mix, paint, paintColors, photograph } from './helpers/images.ts';

const SCALE = 8;
const CORNERS = cornersIn(45 * SCALE, 37);
const ADDRESSES = [VITALIK, ...sampleAddresses(6)].map(checksumAddress);
const honest = (address: string, scale = SCALE): PixelImage => drawCode(address, encode(address).modules, scale);

/** A code that scans as `contains` but shows the letters of `shows`. */
function forge(contains: string, shows: string, scale = SCALE): PixelImage {
  const modules = encode(contains).modules.slice();
  const wanted = textColors(shows);
  TEXT_SQUARES.forEach((square, i) => {
    if (modules[square] !== wanted[i]) for (const flipped of getSteering().text[i]!) modules[flipped]! ^= 1;
  });
  assert.equal(decode((x, y) => modules[y * 37 + x] === 1), contains);
  return drawCode(shows, modules, scale);
}

/**
 * The code of an address with its first letter redrawn as the one that looks most like it. The
 * change is small enough for error correction to hide it from a scanner.
 */
function redrawFirstLetter(address: string): PixelImage {
  const original = textColors(address);
  const [closest] = Array.from('0123456789abcdefABCDEF', (letter) => `0x${letter}${address.slice(3)}`)
    .map((shown) => ({ shown, difference: textColors(shown).filter((color, i) => color !== original[i]).length }))
    .filter(({ difference }) => difference > 0)
    .sort((a, b) => a.difference - b.difference);
  const modules = encode(address).modules.slice();
  const wanted = textColors(closest!.shown);
  TEXT_SQUARES.forEach((square, i) => (modules[square] = wanted[i]!));
  return drawCode(closest!.shown, modules, SCALE);
}

// The first rule: a fake never passes as genuine.

test('catches codes that show the letters of another address', () => {
  ADDRESSES.forEach((shown, i) => {
    const other = ADDRESSES[(i + 1) % ADDRESSES.length]!;
    // Every second one also shares the first and last four characters, like real scams do.
    const contains = i % 2 ? checksumAddress(`${shown.slice(0, 6)}${other.slice(6, 38)}${shown.slice(-4)}`.toLowerCase()) : other;
    const { image, corners } = photograph(forge(contains, shown), CORNERS, i * 53);
    assert.equal(verify(contains, image, corners), 'fake');
  });
});

test('never accepts a code in which a single letter was redrawn, not even in gray', () => {
  for (const address of ADDRESSES) {
    for (const strength of [1, 0.7, 0.45]) {
      const image = mix(honest(address), redrawFirstLetter(address), strength);
      assert.notEqual(verify(address, image, CORNERS), 'genuine', `${address} at ${strength}`);
      assert.notEqual(verify(address, blur(image, 2), CORNERS), 'genuine', `${address} at ${strength}, blurred`);
    }
  }
});

const [CONTAINS, SHOWS] = [ADDRESSES[1]!, ADDRESSES[0]!];
/** How dark a gray pixel is, from 0 to 1. */
const ink = ({ data, width }: PixelImage, x: number, y: number): number => 1 - data[(y * width + x) * 4]! / 255;

test('never accepts letters hidden in colors', () => {
  // Magenta and yellow add up to the same brightness, but people and scanners tell them apart easily.
  const [right, seen] = [honest(CONTAINS), forge(CONTAINS, SHOWS)];
  const image = paintColors(right.width, right.height, (x, y) => {
    const sum = ink(right, x, y) > 0.5 ? 330 : 510;
    return ink(seen, x, y) > 0.5 ? [sum / 2, 0, sum / 2, 255] : [sum / 2, sum / 2, 0, 255];
  });
  assert.notEqual(verify(CONTAINS, image, CORNERS), 'genuine');

  // One color channel shows the right letters, the others do not.
  for (const channel of [0, 1, 2]) {
    const mixed = paintColors(right.width, right.height, (x, y) =>
      [0, 1, 2, 3].map((c) => (c === 3 ? 255 : 255 * (1 - ink(c === channel ? right : seen, x, y)))),
    );
    assert.notEqual(verify(CONTAINS, mixed, CORNERS), 'genuine');
  }
});

test('never accepts letters hidden between fine dots', () => {
  // The right letters on a quarter of the pixels, the wrong ones everywhere else. A check that only
  // looks at some points, in the middle of every four pixels for example, would see nothing wrong.
  const scale = 24;
  const isDot = (x: number, y: number): boolean => [1, 2].includes(x % 4) && [1, 2].includes(y % 4);
  const [right, seen] = [honest(CONTAINS, scale), forge(CONTAINS, SHOWS, scale)];
  const image = paint(right.width, right.height, (x, y) => 255 * (1 - ink(isDot(x, y) ? right : seen, x, y)));
  assert.notEqual(verify(CONTAINS, image, cornersIn(right.width, 37)), 'genuine');
});

test('never accepts letters hidden by transparency', () => {
  const right = honest(CONTAINS);
  const seen = forge(CONTAINS, SHOWS);
  const image = paintColors(right.width, right.height, (x, y) => {
    const gray = 255 * (1 - ink(right, x, y));
    return [gray, gray, gray, ink(seen, x, y) < ink(right, x, y) ? 0 : 255];
  });
  assert.equal(verify(CONTAINS, image, CORNERS), 'unknown');
});

test('never accepts a letter reshaped by moving ink around inside a square', () => {
  // Every square keeps the right amount of ink, but it is laid out like in another letter.
  const address = checksumAddress(`0x0${'5'.repeat(39)}`);
  const [right, seen] = [honest(address), drawCode(`0xD${address.slice(3)}`, encode(address).modules, SCALE)];
  const average = (image: PixelImage, x: number, y: number): number => {
    let sum = 0;
    for (let i = 0; i < SCALE * SCALE; i++) sum += ink(image, x - (x % SCALE) + (i % SCALE), y - (y % SCALE) + Math.floor(i / SCALE));
    return sum / SCALE ** 2;
  };
  const image = paint(right.width, right.height, (x, y) => {
    const [wanted, have] = [average(right, x, y), average(seen, x, y)];
    return 255 * (have > wanted ? 1 - (ink(seen, x, y) * wanted) / have : ((1 - ink(seen, x, y)) * (1 - wanted)) / (1 - have || 1));
  });
  assert.notEqual(verify(address, image, CORNERS), 'genuine');
});

test('never accepts the letters of another address as a faint shadow over the right ones', () => {
  const both = mix(honest(CONTAINS), drawCode(SHOWS, encode(CONTAINS).modules, SCALE), 0.15);
  assert.notEqual(verify(CONTAINS, both, CORNERS), 'genuine');
});

test('does not accept an address that does not belong to the code', () => {
  ADDRESSES.forEach((address, i) => assert.notEqual(verify(ADDRESSES[(i + 1) % ADDRESSES.length]!, honest(address), CORNERS), 'genuine'));
});

// The second rule: honest codes are recognized whenever the image is good enough.

test('accepts honest codes', () => {
  for (const address of ADDRESSES) assert.equal(verify(address, honest(address), CORNERS), 'genuine');
});

test('accepts honest codes at any size, from 180 pixels to the default of toPNG and beyond', () => {
  for (const scale of [4, 5, 6, 12, 24, 36]) {
    for (const address of ADDRESSES.slice(0, 2)) {
      assert.equal(verify(address, honest(address, scale), cornersIn(45 * scale, 37)), 'genuine', `${scale} pixels per square`);
    }
  }
});

test('accepts honest codes at any angle and tilted', () => {
  ADDRESSES.forEach((address, i) => {
    const { image, corners } = photograph(honest(address), CORNERS, i * 53);
    assert.equal(verify(address, image, corners), 'genuine', `${i * 53} degrees`);
  });
});

test('accepts corners in any order, and a little off', () => {
  for (const order of [[0, 1, 2, 3], [2, 3, 0, 1], [3, 2, 1, 0], [1, 0, 3, 2]]) {
    const corners = order.map((i) => ({ x: CORNERS[i]!.x + (i % 2 ? 5 : -4), y: CORNERS[i]!.y + (i < 2 ? 4 : -5) }));
    assert.equal(verify(VITALIK, honest(VITALIK), corners), 'genuine', order.join());
  }
});

test('copes with blur', () => {
  for (const address of ADDRESSES) assert.equal(verify(address, blur(honest(address), 2), CORNERS), 'genuine');
});

// Everything else is unknown.

test('does not call an ordinary QR code fake', () => {
  // Real data in a QR code looks like noise, which is all that matters here.
  let state = 1;
  const noise = (length: number) => Uint8Array.from({ length }, () => (state = (state * 48271) % 2147483647) & 1);
  const draw = (modules: Uint8Array, size: number) => drawSquares((x, y) => modules[y * size + x] === 1, size, SCALE);
  for (const size of [29, 33, 41]) {
    assert.equal(verify(VITALIK, draw(noise(size * size), size), cornersIn((size + 8) * SCALE, size)), 'unknown');
  }
  // One of the same size, with the same corner squares.
  const { modules } = encode(VITALIK);
  const sameSize = noise(37 * 37).map((dark, square) => (isCorner(square) ? modules[square]! : dark));
  assert.equal(verify(VITALIK, draw(sameSize, 37), CORNERS), 'unknown');
});

test('does not guess when it cannot tell', () => {
  assert.equal(verify(VITALIK, paint(360, 360, () => 255), CORNERS), 'unknown');
  assert.equal(verify(VITALIK, paint(360, 360, (x) => x % 256), CORNERS), 'unknown');
  assert.equal(verify('https://example.com', honest(VITALIK), CORNERS), 'unknown');
  assert.throws(() => verify(VITALIK, honest(VITALIK), CORNERS.slice(1)), RangeError);
});

test('answers quickly when the corners make no sense', () => {
  const [a, b, c, d] = CORNERS as [ImagePoint, ImagePoint, ImagePoint, ImagePoint];
  const shrink = (factor: number) => CORNERS.map(({ x, y }) => ({ x: 180 + (x - 180) * factor, y: 180 + (y - 180) * factor }));
  const started = performance.now();
  for (const corners of [
    [a, a, a, a],
    [a, c, b, d], // crossed
    [a, b, c, { x: 170, y: 170 }], // dented
    [a, b, c, { x: Number.NaN, y: 0 }],
    [a, b, c, { x: Number.NEGATIVE_INFINITY, y: 0 }],
    shrink(0.002),
    shrink(1.5), // outside the image
  ]) {
    assert.equal(verify(VITALIK, honest(VITALIK), corners), 'unknown');
  }
  assert.ok(performance.now() - started < 5000);
});
