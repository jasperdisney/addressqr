import { encode } from './encode.ts';
import { rasterize } from './raster.ts';
import { drawShapes, PICTURE_SIZE } from './shapes.ts';
import { parseColor, resolveColor, type Style } from './style.ts';

export interface PNGOptions extends Style {
  /** Width and height in pixels. Default 1080, minimum 225. */
  size?: number;
}

/** Five pixels per square. Below that, a scanner now and then fails to read a code. */
const MIN_SIZE = PICTURE_SIZE * 5;

/**
 * Draws the QR code for an address as a PNG file. Works in browsers and on servers, without a canvas.
 *
 * @throws {InvalidAddressError} if the address is malformed or its checksum is wrong.
 * @throws {RangeError} if the color is too light, or the size too small, to scan reliably.
 * @throws {TypeError} if the color is not written as `#rrggbb`.
 */
export async function toPNG(address: string, { size = 1080, ...style }: PNGOptions = {}): Promise<Uint8Array<ArrayBuffer>> {
  if (!Number.isInteger(size) || size < MIN_SIZE) {
    throw new RangeError(`The size must be a whole number of at least ${MIN_SIZE} pixels, got ${size}`);
  }
  const color = parseColor(resolveColor(style));
  const coverage = rasterize(drawShapes(encode(address)), size);

  const pixels = new Uint8Array(size * size * 3);
  coverage.forEach((covered, pixel) => {
    for (let channel = 0; channel < 3; channel++) {
      pixels[pixel * 3 + channel] = Math.round(255 + (color[channel]! - 255) * covered);
    }
  });
  return encodePNG(pixels, size);
}

/** Wraps raw RGB pixels in a PNG file. */
async function encodePNG(pixels: Uint8Array, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const rowLength = size * 3;
  const rows = new Uint8Array(size * (rowLength + 1)); // every row starts with a filter byte, 0 for none
  for (let y = 0; y < size; y++) rows.set(pixels.subarray(y * rowLength, (y + 1) * rowLength), y * (rowLength + 1) + 1);

  const header = new DataView(new ArrayBuffer(13));
  header.setUint32(0, size);
  header.setUint32(4, size);
  header.setUint8(8, 8); // bits per channel
  header.setUint8(9, 2); // RGB

  const parts = [
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk('IHDR', new Uint8Array(header.buffer)),
    chunk('IDAT', await deflate(rows)),
    chunk('IEND', new Uint8Array()),
  ];
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(data.length + 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(type), 4);
  bytes.set(data, 8);
  view.setUint32(data.length + 8, crc32(bytes.subarray(4, data.length + 8)));
  return bytes;
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
