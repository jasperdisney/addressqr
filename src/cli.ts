#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { parseArgs } from 'node:util';
import { toPNG, toSVG } from './index.ts';

const HELP = `Turns an EVM address into a QR code that shows the address.

Usage
  addressqr <address> [options]

Options
  -o, --output <file>    Write to a .svg or .png file. Without it, the SVG goes to stdout.
      --size <pixels>    Width and height of a PNG. Default 1080.
      --color <#rrggbb>  A dark color to use instead of black.
  -h, --help             Show this help.
  -v, --version          Show the version.

Example
  addressqr 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 -o vitalik.png
`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      output: { type: 'string', short: 'o' },
      size: { type: 'string' },
      color: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });

  if (values.help) return void process.stdout.write(HELP);
  if (values.version) {
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return void console.log(version);
  }

  const [address, ...extra] = positionals;
  if (address === undefined) throw new Error('No address given. Try addressqr --help');
  if (extra.length > 0) throw new Error(`Expected one address, got ${positionals.length}`);

  const { output, size, color } = values;
  const style = color === undefined ? {} : { color };
  const extension = output === undefined ? '.svg' : extname(output).toLowerCase();

  if (extension === '.png') {
    writeFileSync(output!, await toPNG(address, { ...style, ...(size !== undefined && { size: Number(size) }) }));
  } else if (extension === '.svg') {
    if (size !== undefined) throw new Error('--size only applies to PNG files. An SVG has no fixed size.');
    const svg = toSVG(address, style);
    if (output === undefined) console.log(svg);
    else writeFileSync(output, svg);
  } else {
    throw new Error(`Cannot write "${output}". The file name must end in .svg or .png`);
  }
}

main().catch((error: Error) => {
  console.error(`addressqr: ${error.message}`);
  process.exitCode = 1;
});
