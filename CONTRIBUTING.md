# Contributing

Reports of phones, wallet apps or printers that have trouble with a code are the most useful help right now. [Open an issue](https://github.com/jasperdisney/addressqr/issues/new/choose) and tell us which one.

## Working on the code

You need Node 24, which runs the TypeScript sources directly.

```bash
npm install
npm test
npm run typecheck
```

The table at the end of the [README](README.md#how-it-works) says what every file does.

## Rules

- **The picture of an address never changes.** People rely on it. If the test vectors fail, the change needs a new major version and a new version of [SPEC.md](SPEC.md).
- **`verify` never says `'genuine'` for a fake.** When in doubt it says `'unknown'`. If you find a new trick, add it to `test/verify.test.ts` first. If it works on the published version, please [report it in private](SECURITY.md).
- **No dependencies.**

## Releasing

1. Update the version in `package.json` with `npm version`, and describe the changes in `CHANGELOG.md`.
2. Publish a release on GitHub with the tag `v` plus the version. [A workflow](.github/workflows/publish.yml) tests it and publishes it to npm.
