# addressQR

[![CI](https://github.com/ethereumux/addressqr/actions/workflows/ci.yml/badge.svg)](https://github.com/ethereumux/addressqr/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@ethereumux/addressqr)](https://www.npmjs.com/package/@ethereumux/addressqr)

QR codes for Ethereum and other EVM addresses that show the address itself.

<a href="https://addressqr.pages.dev"><img src="https://raw.githubusercontent.com/ethereumux/addressqr/main/assets/example.svg" width="300" alt="A QR code whose middle reads d8dA 6BF2, 7aA9 6045"></a>

**Try it with your address: [addressqr.pages.dev](https://addressqr.pages.dev)**

To a person, all QR codes look the same. These show the first and last 8 characters, so you can see which address it is before you scan it.

- **A normal QR code.** Any scanner reads the full address.
- **One address, one picture.** It looks the same everywhere, every time.
- **Catches typos** in addresses that have a checksum.
- **Can spot fakes** that show one address and contain another, if your app [checks the scan](#check-a-scanned-code).
- **No dependencies.** Runs in Node 22+ and in browsers from 2023 or newer.

## Install

```bash
npm install @ethereumux/addressqr
```

## Use

```js
import { toSVG, toPNG } from '@ethereumux/addressqr';

const address = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const svg = toSVG(address);       // a string
const png = await toPNG(address); // the bytes of a PNG file
```

On a web page:

```js
document.querySelector('#qr').innerHTML = toSVG(address);
```

In React:

```jsx
<img
  src={`data:image/svg+xml,${encodeURIComponent(toSVG(address))}`}
  width={240}
  height={240}
  alt={address}
/>
```

In a terminal:

```bash
npx @ethereumux/addressqr 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 -o code.png
```

Show it at 225 pixels or more, and keep the white margin. Scanners need both.

## API

| Function | Returns |
| --- | --- |
| `toSVG(address, { color })` | An SVG string, without a fixed size |
| `toPNG(address, { color, size })` | A promise of the bytes of a PNG file |
| `verify(address, image, corners)` | `'genuine'`, `'fake'` or `'unknown'`, see [below](#check-a-scanned-code) |
| `encode(address)` | `{ address, size, modules }`, to draw the code yourself. `modules` has one number per square, row by row: `1` is dark, `0` is light |
| `checksumAddress(address)` | The address with its official [EIP-55](https://eips.ethereum.org/EIPS/eip-55) capitalization |

- `color` is black by default. Another color has to be very dark: red, green and blue at most `41` (hex) each, like `#1a2341`.
- `size` is the width and height in pixels, `1080` by default and at least `225`.

A bad address throws an `InvalidAddressError`. Its `reason` is `'checksum'` for a typo, and `'format'` if it is not an EVM address at all. Addresses in all lowercase have no checksum, so typos in them cannot be caught.

## Check a scanned code

Anyone can draw a code that shows one address and contains another. But every address has only one correct picture, so a wallet can find out:

```js
import { verify } from '@ethereumux/addressqr';

const [code] = await new BarcodeDetector({ formats: ['qr_code'] }).detect(canvas);
const { width, height } = canvas;
const image = canvas.getContext('2d').getImageData(0, 0, width, height);

const result = verify(code.rawValue, image, code.cornerPoints);
```

| Result | Meaning | What to do |
| --- | --- | --- |
| `'genuine'` | The letters belong to the address in the code | Carry on |
| `'fake'` | The letters belong to another address | Stop and warn |
| `'unknown'` | An ordinary QR code, or an unclear image | Try another image, or treat it like any QR code. Never say that the letters match |

It works with any scanner that reports the four corners of the code, and takes a fraction of a second, so call it once per scan.

**Genuine does not mean safe.** It does not say who owns the address, and scammers generate addresses that start and end like yours. [Some have matched 20 characters](https://arxiv.org/html/2501.16681v3), and these codes show 16. So before sending, a wallet should also:

1. Show the full address.
2. Compare all of it with the addresses the user has saved or paid before.
3. Show its [ENS name](https://docs.ens.domains/web/reverse), if it has one.

## What has been tested

- **Scanning:** hundreds of codes with Apple's two built-in scanners, including small, tilted and dim ones, and a few with a phone. None was ever read as a wrong address. Very blurry images often cannot be read.
- **`verify`:** simulated camera images. It accepted none of 3,434 fakes, and confirmed 486 of 501 honest codes. The other 15, in deep shadow, were `'unknown'`. Tiny changes, like an `8` nudged towards a `B`, can still get past it.
- **Not yet:** Android phones, wallet apps, paper, and `verify` with a real camera. [Tell us how it goes.](https://github.com/ethereumux/addressqr/issues/new/choose)

## How it works

An address fills less than half of the QR code. Scanners ignore the rest, so this library picks those bits to make the middle of the code spell out the address. [SPEC.md](https://github.com/ethereumux/addressqr/blob/main/SPEC.md) describes every step, so you can make the same picture in another language.

## Contributing

See [CONTRIBUTING.md](https://github.com/ethereumux/addressqr/blob/main/CONTRIBUTING.md). If you can make a fake pass as genuine, please [report it in private](https://github.com/ethereumux/addressqr/blob/main/SECURITY.md).

## License

[MIT](https://github.com/ethereumux/addressqr/blob/main/LICENSE)

An independent project, not affiliated with the Ethereum Foundation.
