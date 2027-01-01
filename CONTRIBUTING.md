# Contributing

Reports of phones, wallet apps or printers that have trouble with a code are the most useful help right now. [Open an issue](https://github.com/jasperdisney/addressqr/issues/new/choose) and tell us which one.

## Working on the code

You need Node 24, which runs the TypeScript sources directly.

```bash
npm install
npm test
npm run typecheck
```

| File | What it does |
| --- | --- |
| [`address.ts`](src/address.ts), [`keccak.ts`](src/keccak.ts) | Check the address |
| [`qr.ts`](src/qr.ts) | The parts of the QR standard that are needed |
| [`font.ts`](src/font.ts), [`text.ts`](src/text.ts), [`geometry.ts`](src/geometry.ts) | Draw the letters and place them |
| [`steer.ts`](src/steer.ts) | Find which bits change which squares |
| [`pattern.ts`](src/pattern.ts) | Judge and draw the lines and dots |
| [`encode.ts`](src/encode.ts) | Put it all together |
| [`shapes.ts`](src/shapes.ts), [`style.ts`](src/style.ts), [`svg.ts`](src/svg.ts), [`raster.ts`](src/raster.ts), [`png.ts`](src/png.ts) | Draw the picture and write the files |
| [`verify.ts`](src/verify.ts), [`photo.ts`](src/photo.ts) | Tell honest codes from fakes |
| [`index.ts`](src/index.ts), [`cli.ts`](src/cli.ts) | What the package exports, and the terminal command |

## Rules

- **The picture of an address never changes.** People rely on it. If the test vectors fail, the change needs a new major version and a new version of [SPEC.md](SPEC.md).
- **`verify` never says `'genuine'` for a fake.** When in doubt it says `'unknown'`. If you find a new trick, add it to `test/verify.test.ts` first. If it works on the published version, please [report it in private](SECURITY.md).
- **No dependencies.**

## Releasing

1. Update the version in `package.json` with `npm version`, and describe the changes in `CHANGELOG.md`.
2. Publish a release on GitHub with the tag `v` plus the version. [A workflow](.github/workflows/publish.yml) tests it and publishes it to npm.
