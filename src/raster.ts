import { distanceToLine, flatten, type Stroke } from './geometry.ts';
import { MARGIN, PICTURE_SIZE } from './shapes.ts';

/** Works out how much of each pixel the strokes cover, from 0 to 1, in a picture of `size` by `size` pixels. */
export function rasterize(strokes: readonly Stroke[], size: number): Float32Array {
  const scale = size / PICTURE_SIZE; // pixels per square
  const coverage = new Float32Array(size * size);
  const toPixel = (value: number): number => Math.max(0, Math.min(size, Math.round((value + MARGIN) * scale)));

  for (const { path, width } of strokes) {
    const reach = width / 2 + 1 / scale;
    for (const points of flatten(path)) {
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1]!, points[i]!];
        const [left, right] = [toPixel(Math.min(a[0], b[0]) - reach), toPixel(Math.max(a[0], b[0]) + reach)];
        const [top, bottom] = [toPixel(Math.min(a[1], b[1]) - reach), toPixel(Math.max(a[1], b[1]) + reach)];
        for (let y = top; y < bottom; y++) {
          for (let x = left; x < right; x++) {
            const distance = distanceToLine((x + 0.5) / scale - MARGIN, (y + 0.5) / scale - MARGIN, a, b);
            const covered = 0.5 + (width / 2 - distance) * scale;
            if (covered > coverage[y * size + x]!) coverage[y * size + x] = Math.min(1, covered);
          }
        }
      }
    }
  }
  return coverage;
}
