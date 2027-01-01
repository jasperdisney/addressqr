# Security

## Reporting a problem

Please [report it in private](https://github.com/jasperdisney/addressqr/security/advisories/new), not in a public issue.

These matter most:

- `verify` says `'genuine'` for a code that clearly shows the letters of another address.
- A code scans as a different address than the one it was made for.
- An address with a typo in its checksum is accepted.

A picture that shows the problem, and the address you passed in, are all we need.

## What is not a security problem

- Two different addresses with the same first and last 8 characters. Their codes show the same letters, and both are genuine. See [the README](README.md#check-a-scanned-code).
- `verify` says `'unknown'` for an honest code. It does that whenever it is not sure. If it happens with a clear photo, please open a normal issue.

## Supported versions

Only the latest version gets fixes.
