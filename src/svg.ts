import { encode } from './encode.ts';
import type { Stroke } from './geometry.ts';
import { drawShapes, MARGIN, PICTURE_SIZE } from './shapes.ts';
import { resolveColor, type Style } from './style.ts';

/**
 * Draws the QR code for an address as an SVG string. It has no fixed size: it fills whatever
 * space the page gives it, and stays sharp at any size.
 *
 * @throws {InvalidAddressError} if the address is malformed or its checksum is wrong.
 * @throws {RangeError} if the color is too light to scan reliably.
 * @throws {TypeError} if the color is not written as `#rrggbb`.
 */
export function toSVG(address: string, style: Style = {}): string {
  const color = resolveColor(style);
  const encoded = encode(address);
  const box = `x="${-MARGIN}" y="${-MARGIN}" width="${PICTURE_SIZE}" height="${PICTURE_SIZE}"`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-MARGIN} ${-MARGIN} ${PICTURE_SIZE} ${PICTURE_SIZE}" role="img" aria-label="QR code for ${encoded.address}">`,
    `<rect ${box} fill="#ffffff"/>`,
    `<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">`,
    ...paths(drawShapes(encoded)),
    '</g>',
    '</svg>',
  ].join('');
}

/** Strokes of the same width share one `<path>`, which keeps the file small. */
function paths(strokes: readonly Stroke[]): string[] {
  const byWidth = new Map<number, string>();
  for (const { path, width } of strokes) byWidth.set(width, (byWidth.get(width) ?? '') + path.replaceAll(/ (?=[MLC])/g, ''));
  return Array.from(byWidth, ([width, path]) => `<path stroke-width="${width}" d="${path}"/>`);
}
