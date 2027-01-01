import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { encode, toPNG, toSVG } from '../src/index.ts';
import { VITALIK } from './helpers/addresses.ts';
import { decode } from './helpers/decode.ts';

/** Reads the pixels back from a PNG made by `toPNG`. */
function readPNG(png: Uint8Array): { width: number; height: number; pixel: (x: number, y: number) => number[] } {
  const file = Buffer.from(png);
  assert.equal(file.subarray(1, 4).toString(), 'PNG');
  const [width, height] = [file.readUInt32BE(16), file.readUInt32BE(20)];
  const start = file.indexOf('IDAT') + 4;
  const rows = inflateSync(file.subarray(start, start + file.readUInt32BE(start - 8)));
  return { width, height, pixel: (x, y) => [...rows.subarray(y * (width * 3 + 1) + 1 + x * 3).subarray(0, 3)] };
}

test('a PNG scans at every size', async () => {
  for (const size of [225, 500, 1080]) {
    const { width, height, pixel } = readPNG(await toPNG(VITALIK, { size }));
    assert.deepEqual([width, height], [size, size]);
    const scale = size / 45;
    const isDark = (x: number, y: number) => pixel(Math.floor((x + 4.5) * scale), Math.floor((y + 4.5) * scale))[0]! < 128;
    assert.equal(decode(isDark), VITALIK);
  }
});

test('the PNG has a white margin and one color, black by default', async () => {
  for (const [options, expected] of [[{}, [0x0b, 0x0d, 0x12]], [{ color: '#1a0033' }, [0x1a, 0x00, 0x33]]] as const) {
    const { pixel } = readPNG(await toPNG(VITALIK, { size: 450, ...options }));
    const centerOf = (x: number, y: number) => pixel((x + 4) * 10 + 5, (y + 4) * 10 + 5);
    assert.deepEqual(centerOf(-1, -1), [255, 255, 255]);
    assert.deepEqual(centerOf(3, 3), expected); // a corner square
    assert.deepEqual(centerOf(6, 30), expected); // the small square
  }
});

test('the SVG names the address and uses one color, black by default', () => {
  const svg = toSVG(VITALIK.toLowerCase());
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="-4 -4 45 45"/);
  assert.ok(svg.includes(`aria-label="QR code for ${VITALIK}"`));
  assert.deepEqual(new Set(svg.match(/#[0-9a-f]{6}/g)), new Set(['#ffffff', '#0b0d12']));
  assert.equal(toSVG(VITALIK, { color: '#1a0033' }), svg.replace('#0b0d12', '#1a0033'));
});

test('the SVG draws a line or a dot over every dark pattern square', () => {
  const { modules, size } = encode(VITALIK);
  const [, path] = /stroke-width="0.86" d="([^"]+)"/.exec(toSVG(VITALIK))!;
  const covered = new Set<string>();
  for (const [, ...ends] of path!.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)(?=M|$)/g)) {
    const [x1, y1, x2, y2] = ends.map((value) => Math.floor(Number(value)));
    for (let y = y1!; y <= y2!; y++) for (let x = x1!; x <= x2!; x++) covered.add(`${x},${y}`);
  }
  for (let y = 24; y < 28; y++) {
    for (let x = 0; x < size; x++) assert.equal(covered.has(`${x},${y}`), modules[y * size + x] === 1, `square ${x},${y}`);
  }
});

test('rejects colors and sizes that would not scan well', async () => {
  assert.throws(() => toSVG(VITALIK, { color: '#888888' }), RangeError);
  assert.throws(() => toSVG(VITALIK, { color: '#0000ff' }), RangeError); // looks dark, scans badly
  assert.throws(() => toSVG(VITALIK, { color: 'black' }), TypeError);
  assert.doesNotThrow(() => toSVG(VITALIK, { color: '#414141' }));
  await assert.rejects(toPNG(VITALIK, { size: 100 }), RangeError);
  await assert.rejects(toPNG(VITALIK, { size: 500.5 }), RangeError);
});
