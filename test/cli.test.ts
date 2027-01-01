import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { toPNG, toSVG } from '../src/index.ts';
import { VITALIK } from './helpers/addresses.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'addressqr-'));
after(() => rmSync(folder, { recursive: true }));

const run = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

test('prints an SVG by default', () => {
  const { stdout, status } = run(VITALIK);
  assert.equal(status, 0);
  assert.equal(stdout, `${toSVG(VITALIK)}\n`);
});

test('writes PNG and SVG files', async () => {
  const [png, svg] = [join(folder, 'code.png'), join(folder, 'code.svg')];
  assert.equal(run(VITALIK, '-o', png, '--size', '450').status, 0);
  assert.equal(run(VITALIK, '--output', svg, '--color', '#1a0033').status, 0);
  assert.deepEqual(new Uint8Array(readFileSync(png)), await toPNG(VITALIK, { size: 450 }));
  assert.equal(readFileSync(svg, 'utf8'), toSVG(VITALIK, { color: '#1a0033' }));
});

test('explains what went wrong, without a stack trace', () => {
  for (const [args, message] of [
    [[], /No address given/],
    [['0x123'], /40 hex digits/],
    [[VITALIK, '-o', 'code.jpg'], /must end in \.svg or \.png/],
    [[VITALIK, '--size', '500'], /--size only applies to PNG/],
    [[VITALIK, '--wrong'], /--wrong/],
  ] as const) {
    const { stderr, status } = run(...args);
    assert.equal(status, 1);
    assert.match(stderr, message);
    assert.equal(stderr.trim().split('\n').length, 1);
  }
});
