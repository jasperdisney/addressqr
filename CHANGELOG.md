# Changelog

This project follows [semantic versioning](https://semver.org). A change to the picture of an existing address is a breaking change.

## 0.1.0

First version.

- `toSVG` and `toPNG` draw the QR code of an EVM address, with its first and last 8 characters in the middle.
- `verify` tells whether a scanned code shows the letters of the address it contains.
- `encode` returns the squares, for drawing the code yourself.
- `checksumAddress` checks and capitalizes an address.
- `addressqr` does the same in a terminal.
