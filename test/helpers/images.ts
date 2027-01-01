import type { ImagePoint, PixelImage } from '../../src/index.ts';
import { brightnessAt } from '../../src/photo.ts';
import { rasterize } from '../../src/raster.ts';
import { drawShapes } from '../../src/shapes.ts';

const MARGIN = 4;

/** Where the corners of a code land in a square picture, clockwise from the top left. */
export const cornersIn = (size: number, columns: number): ImagePoint[] => {
  const [near, far] = [(MARGIN * size) / (columns + 2 * MARGIN), ((columns + MARGIN) * size) / (columns + 2 * MARGIN)];
  return [{ x: near, y: near }, { x: far, y: near }, { x: far, y: far }, { x: near, y: far }];
};

/** Draws the letters of an address over the given squares, which may belong to another address. */
export function drawCode(address: string, modules: Uint8Array, scale: number): PixelImage {
  const size = 45 * scale;
  const coverage = rasterize(drawShapes({ address, size: 37, modules }), size);
  return paint(size, size, (x, y) => 255 - 243 * coverage[y * size + x]!);
}

/** Lays one image over another. At `strength` 0 only the first one shows, at 1 only the second. */
export const mix = (first: PixelImage, second: PixelImage, strength: number): PixelImage =>
  paint(first.width, first.height, (x, y) => {
    const i = (y * first.width + x) * 4;
    return first.data[i]! + (second.data[i]! - first.data[i]!) * strength;
  });

/** Draws squares the plain way, `scale` pixels each, inside a white margin. */
export function drawSquares(isDark: (x: number, y: number) => boolean, columns: number, scale: number): PixelImage {
  const size = (columns + 2 * MARGIN) * scale;
  return paint(size, size, (px, py) => {
    const [x, y] = [Math.floor(px / scale) - MARGIN, Math.floor(py / scale) - MARGIN];
    return x >= 0 && x < columns && y >= 0 && y < columns && isDark(x, y) ? 40 : 255;
  });
}

/** Builds an image from the red, green, blue and alpha of every pixel. */
export function paintColors(width: number, height: number, color: (x: number, y: number) => readonly number[]): PixelImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const pixel = color(i % width, Math.floor(i / width));
    for (let channel = 0; channel < 4; channel++) data[i * 4 + channel] = pixel[channel]!;
  }
  return { data, width, height };
}

/** Builds a gray image from the brightness of every pixel. */
export function paint(width: number, height: number, brightness: (x: number, y: number) => number): PixelImage {
  return paintColors(width, height, (x, y) => {
    const gray = brightness(x, y);
    return [gray, gray, gray, 255];
  });
}

/** Looks at an image from an angle: turned, smaller on one side, and darker towards the bottom. */
export function photograph(image: PixelImage, corners: readonly ImagePoint[], degrees: number): { image: PixelImage; corners: ImagePoint[] } {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin, half] = [Math.cos(angle), Math.sin(angle), image.width / 2];
  const TILT = 0.15 / image.width;
  const toPhoto = ({ x, y }: ImagePoint): ImagePoint => {
    const [u, v] = [(x - half) * cos - (y - half) * sin, (x - half) * sin + (y - half) * cos];
    const depth = 1 + TILT * v;
    return { x: u / depth + image.width * 0.8, y: v / depth + image.width * 0.8 };
  };
  const size = Math.round(image.width * 1.6);
  const photo = paint(size, size, (px, py) => {
    const [a, b] = [px + 0.5 - image.width * 0.8, py + 0.5 - image.width * 0.8];
    const depth = 1 / (1 - TILT * b);
    const [u, v] = [a * depth, b * depth];
    const [x, y] = [u * cos + v * sin + half, v * cos - u * sin + half];
    const isInside = x >= 0 && x < image.width && y >= 0 && y < image.height;
    const value = isInside ? 255 * brightnessAt(image, { x, y }) : 120;
    return value * (1 - (0.5 * py) / size);
  });
  return { image: photo, corners: corners.map(toPhoto) };
}

/** Averages every pixel with its neighbors, `radius` pixels in each direction. */
export function blur(image: PixelImage, radius: number): PixelImage {
  return paint(image.width, image.height, (x, y) => {
    let [sum, count] = [0, 0];
    for (let row = Math.max(0, y - radius); row <= Math.min(image.height - 1, y + radius); row++) {
      for (let column = Math.max(0, x - radius); column <= Math.min(image.width - 1, x + radius); column++) {
        sum += image.data[(row * image.width + column) * 4]!;
        count++;
      }
    }
    return sum / count;
  });
}
