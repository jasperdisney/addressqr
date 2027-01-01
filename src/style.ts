/** How the picture looks. The background is always white, because scanners rely on it. */
export interface Style {
  /** The color of the code, as `#rrggbb`. Default `#0b0d12`, a soft black. */
  color?: string;
}

const DEFAULT_COLOR = '#0b0d12';

/**
 * The most red, green or blue a color may contain. Judging the channels one by one matters: a pure
 * blue looks dark to people, but scanners see it as light. At this limit codes scan about as well
 * as black ones; beyond it, blurry and dim scans start to fail more often.
 */
const MAX_CHANNEL = 0x41;

/** Returns the color to use. Rejects colors that would not scan well. */
export function resolveColor({ color = DEFAULT_COLOR }: Style): string {
  if (Math.max(...parseColor(color)) > MAX_CHANNEL) {
    throw new RangeError(
      `The color ${color} is too light to scan reliably. Red, green and blue may each be 41 (hex) at most, as in #1a2341.`,
    );
  }
  return color;
}

/** Splits `#rrggbb` into three numbers from 0 to 255. */
export function parseColor(color: string): [red: number, green: number, blue: number] {
  const digits = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (digits === undefined) throw new TypeError(`Expected a color like ${DEFAULT_COLOR}, got "${color}"`);
  return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16)) as [number, number, number];
}
