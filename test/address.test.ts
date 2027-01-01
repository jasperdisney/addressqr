import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checksumAddress, InvalidAddressError } from '../src/index.ts';
import { keccak256 } from '../src/keccak.ts';

// The examples from https://eips.ethereum.org/EIPS/eip-55
const OFFICIAL = [
  '0x52908400098527886E0F7030069857D2E4169EE7',
  '0x8617E340B3D01FA5F11F306F4090FD50E238070D',
  '0xde709f2102306220921060314715629080e2fb77',
  '0x27b1fdb04752bbc536007a920d24acb045561c26',
  '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
  '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359',
  '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB',
  '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb',
];

test('capitalizes addresses like the EIP-55 examples', () => {
  for (const address of OFFICIAL) {
    assert.equal(checksumAddress(address), address);
    assert.equal(checksumAddress(address.toLowerCase()), address);
    assert.equal(checksumAddress(`0x${address.slice(2).toUpperCase()}`), address);
  }
});

test('ignores spaces around a pasted address', () => {
  assert.equal(checksumAddress(`  ${OFFICIAL[4]}\n`), OFFICIAL[4]);
});

test('catches a typo in a mixed-case address', () => {
  const typo = OFFICIAL[4]!.replace('5aAeb', '5aAec');
  assert.throws(() => checksumAddress(typo), (error) => error instanceof InvalidAddressError && error.reason === 'checksum');
});

test('rejects anything that is not an address', () => {
  const short = OFFICIAL[0]!.slice(0, -1);
  for (const input of ['', 'vitalik.eth', short, `${OFFICIAL[0]}0`, OFFICIAL[0]!.slice(2), `0x${'g'.repeat(40)}`]) {
    assert.throws(() => checksumAddress(input), (error) => error instanceof InvalidAddressError && error.reason === 'format', input);
  }
});

test('explains a missing address to JavaScript users', () => {
  assert.throws(() => checksumAddress(undefined as unknown as string), InvalidAddressError);
});

test('hashes like the published Keccak-256 test vectors', () => {
  const hash = (text: string) => keccak256(new TextEncoder().encode(text));
  assert.equal(hash(''), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  assert.equal(hash('abc'), '4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
});
