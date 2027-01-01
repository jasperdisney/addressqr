# addressqr

[![CI](https://github.com/jasperdisney/addressqr/actions/workflows/ci.yml/badge.svg)](https://github.com/jasperdisney/addressqr/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/addressqr)](https://www.npmjs.com/package/addressqr)

QR codes for EVM addresses that show the address itself.

<img src="https://raw.githubusercontent.com/jasperdisney/addressqr/main/assets/example.svg" width="300" alt="A QR code whose middle reads d8dA 6BF2, 7aA9 6045">

Every QR code looks the same to a person. These show the first and last 8 characters, so you can see which address you are looking at before you scan it.

- **Still a normal QR code.** Any scanner reads the full address. The letters are part of the code, not a sticker on top, so error correction stays free for real damage.
- **One address, one picture.** The same address always gives the same image.
- **Catches typos.** A mixed-case address with a wrong checksum is refused.
- **Catches fakes.** Wallets can check that the letters on a scanned code belong to the address in it.
- **Small.** No dependencies. Runs in Node 22+ and in browsers from 2023 or newer.

## Install

```bash
npm install addressqr
```

## Use

```js
import { toSVG, toPNG } from 'addressqr';

const svg = toSVG('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045');       // string
const png = await toPNG('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'); // Uint8Array
```

On a web page:

```js
document.querySelector('#qr').innerHTML = toSVG(address);
```

In React:

```jsx
const src = useMemo(() => `data:image/svg+xml,${encodeURIComponent(toSVG(address))}`, [address]);

<img src={src} width={240} height={240} alt={`QR code for ${address}`} />
```

In a terminal:

```bash
npx addressqr 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 -o vitalik.png
```

## API

### `toSVG(address, options?)`

Returns an SVG string. It has no fixed size, so set the size where you use it.

### `toPNG(address, options?)`

Returns a promise of the bytes of a PNG file.

### Options

| Option | Default | |
| --- | --- | --- |
| `color` | `#0b0d12`, a soft black | A color of your own. Red, green and blue must each be `41` (hex) or less, like `#1a2341` |
| `size` | `1080` | Only for `toPNG`: width and height in pixels, at least `225` |

Lighter colors and smaller sizes throw a `RangeError`, because they made scans fail in testing. A color in any other notation throws a `TypeError`. The background is always white.

### `encode(address)`

Returns `{ address, size, modules }`, for drawing the code yourself. `modules` holds one number per square, row by row: `1` is dark, `0` is light.

### `verify(address, image, corners)`

Returns `'genuine'`, `'fake'` or `'unknown'`. See [Safety](#safety).

- `address`: what the scanner read.
- `image`: `{ data, width, height }` with RGBA pixels, like the `ImageData` of a canvas.
- `corners`: four `{ x, y }` points in that image, in order around the code. They may be off by about one square. Any other number of points throws a `RangeError`.

It takes 0.1 to 0.5 seconds on a laptop, so call it once after a scan and not for every camera frame.

### `checksumAddress(address)`

Returns the address with its official [EIP-55](https://eips.ethereum.org/EIPS/eip-55) capitalization.

### Errors

All of these except `verify` throw an `InvalidAddressError` for a bad address. Its `reason` tells you what to say to the user:

```js
import { InvalidAddressError, toSVG } from 'addressqr';

try {
  return toSVG(input);
} catch (error) {
  if (!(error instanceof InvalidAddressError)) throw error;
  return error.reason === 'checksum' ? 'This address has a typo.' : 'This is not an EVM address.';
}
```

An address in all lowercase has no checksum, so typos in it cannot be caught.

## Safety

The letters help people notice mistakes. They are not proof, for two reasons.

### Someone can draw the wrong letters

A code can show one address and scan as another. Every address has only one correct picture, so a wallet can catch this by checking the camera image after a scan:

```js
import { verify } from 'addressqr';

const [code] = await new BarcodeDetector({ formats: ['qr_code'] }).detect(canvas);
const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);

const verdict = verify(code.rawValue, image, code.cornerPoints);
```

`BarcodeDetector` is not in every browser yet, but `verify` works with any scanner that reports the four corners of the code. It returns:

| Verdict | Meaning | What to do |
| --- | --- | --- |
| `'genuine'` | The letters belong to the address in the code | You may say that the letters match |
| `'fake'` | The code shows letters of another address | Stop and warn |
| `'unknown'` | An ordinary QR code, an unclear image, or a code that is not quite right | Never say that the letters match. Try the next camera frame, or treat it like any other QR code |

When in doubt, the check says `'unknown'`. A code with only one wrong letter usually ends up there, and so does an honest code in a deep shadow or a blurry photo.

It makes fakes much harder, not impossible. Someone could still nudge an `8` a little towards a `B`, or a `0` towards a `D`. And it only looks at the code itself, not at anything printed around it.

### Someone can own a similar address

Scammers generate addresses that start and end like yours, then plant them in your transaction history and wait for you to copy one. Showing 16 characters makes this harder than the usual 8, but not impossible: [one group is known to have matched 20](https://arxiv.org/html/2501.16681v3). The code of such an address is `'genuine'`, because it really does belong to that address.

### What a wallet should do after a scan

A genuine code only means that its letters are right. It does not say who owns the address. So before sending:

1. Run `verify`, and warn if the code is a fake.
2. Show the full address, not only its ends.
3. Compare all of it with the addresses the user has saved or paid before, and say so if it is new.
4. Show its [ENS name](https://docs.ens.domains/web/reverse), if it has one that points back to the address.

## Good to know

- **Keep the white margin.** It is part of the picture, and scanners need it.
- **Show it at 225 pixels or more.** Smaller codes now and then fail to scan.
- **What has been tested:** Apple's two built-in scanners read hundreds of generated codes, including small, tilted, dim and slightly blurred ones, and never read a wrong address. Heavy blur is the main thing that makes a scan fail. One person has also scanned codes with a phone. Android phones, wallet apps and print still need testing, and reports are welcome.
- **How well `verify` does:** on simulated camera images it confirmed 486 of 501 honest codes, and could not tell for the other 15, all in deep shadow. It accepted none of 3,434 fakes, including codes with a single letter redrawn in anything from black to 30% gray. It also refused every trick we could think of: letters hidden in colors, between fine dots, by transparency, or by moving ink around. It has not been tested with a real camera yet.

## How it works

An address fills less than half of the QR code. Scanners ignore the rest, so those bits are free to choose. This library solves for the values that make the middle of the code spell out the address, then uses what is left to tidy up the pattern around it.

[SPEC.md](https://github.com/jasperdisney/addressqr/blob/main/SPEC.md) describes every step, so you can build the same picture in another language.

| File | What it does |
| --- | --- |
| [`address.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/address.ts), [`keccak.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/keccak.ts) | Check the address |
| [`qr.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/qr.ts) | The parts of the QR standard that are needed |
| [`font.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/font.ts), [`text.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/text.ts), [`geometry.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/geometry.ts) | Draw the letters and place them |
| [`steer.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/steer.ts) | Find which bits change which squares |
| [`pattern.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/pattern.ts) | Judge and draw the lines and dots |
| [`encode.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/encode.ts) | Put it all together |
| [`shapes.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/shapes.ts), [`style.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/style.ts), [`svg.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/svg.ts), [`raster.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/raster.ts), [`png.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/png.ts) | Draw the picture and write the files |
| [`verify.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/verify.ts), [`photo.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/photo.ts) | Tell honest codes from fakes |
| [`index.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/index.ts), [`cli.ts`](https://github.com/jasperdisney/addressqr/blob/main/src/cli.ts) | What the package exports, and the terminal command |

## Contributing

Reports of phones, wallet apps and printers are very welcome. See [CONTRIBUTING.md](https://github.com/jasperdisney/addressqr/blob/main/CONTRIBUTING.md), and [SECURITY.md](https://github.com/jasperdisney/addressqr/blob/main/SECURITY.md) if you can make a fake pass as genuine.

## License

[MIT](https://github.com/jasperdisney/addressqr/blob/main/LICENSE)
