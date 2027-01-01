import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checksumAddress, encode, toSVG } from '../src/index.ts';
import { TEXT_SQUARES, textColors } from '../src/text.ts';
import { REPEATED, sampleAddresses, VITALIK } from './helpers/addresses.ts';
import { decode } from './helpers/decode.ts';

test('scans back to the full address, with no errors to correct', () => {
  for (const address of [VITALIK, ...REPEATED, ...sampleAddresses(100)]) {
    const { modules, size } = encode(address);
    assert.equal(decode((x, y) => modules[y * size + x] === 1), checksumAddress(address));
  }
});

test('draws the text exactly', () => {
  for (const address of [VITALIK, ...REPEATED, ...sampleAddresses(100)]) {
    const { modules } = encode(address);
    const expected = textColors(checksumAddress(address));
    TEXT_SQUARES.forEach((square, i) => assert.equal(modules[square], expected[i], `${address}, square ${square}`));
  }
});

test('gives the same picture however the address is capitalized', () => {
  const expected = encode(VITALIK);
  assert.deepEqual(encode(VITALIK.toLowerCase()), expected);
  assert.deepEqual(encode(`0x${VITALIK.slice(2).toUpperCase()}`), expected);
});

// If this fails, existing addresses would get a new picture. That needs a new version of SPEC.md.
test('matches the published test vectors', () => {
  const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
  const vectors: { address: string; modules: string; svg: string }[] = JSON.parse(
    readFileSync(new URL('vectors.json', import.meta.url), 'utf8'),
  );
  for (const { address, modules, svg } of vectors) {
    assert.equal(sha256(encode(address).modules.join('')), modules, `squares of ${address}`);
    assert.equal(sha256(toSVG(address)), svg, `drawing of ${address}`);
  }
});
