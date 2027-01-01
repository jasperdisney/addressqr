/**
 * A small QR reader for tests, written from the standard and sharing no code with `src`.
 * It is stricter than a phone: a single wrong square makes it throw.
 */
const SIZE = 37;

export function decode(isDark: (x: number, y: number) => boolean): string {
  // The picture is turned 90 degrees clockwise, so turn it back first.
  const read = (column: number, row: number): number => Number(isDark(SIZE - 1 - row, column));

  const format = [0, 1, 2, 3, 4, 5, 7, 8].map((row) => read(8, row));
  format.push(read(7, 8), ...[5, 4, 3, 2, 1, 0].map((column) => read(column, 8)));
  const info = (format.reduce((bits, bit, i) => bits | (bit << i), 0) ^ 0b101010000010010) >> 10;
  if (info >> 3 !== 0b01) throw new Error('Expected error correction level L');
  const mask = info & 7;

  const isReserved = (c: number, r: number): boolean =>
    (c < 9 && r < 9) || (c > SIZE - 9 && r < 9) || (c < 9 && r > SIZE - 9) || c === 6 || r === 6 || (Math.abs(c - 30) < 3 && Math.abs(r - 30) < 3);
  const isInverted = (c: number, r: number): boolean => {
    switch (mask) {
      case 0: return (c + r) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (c + r) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((c * r) % 2) + ((c * r) % 3) === 0;
      case 6: return (((c * r) % 2) + ((c * r) % 3)) % 2 === 0;
      default: return (((c + r) % 2) + ((c * r) % 3)) % 2 === 0;
    }
  };

  let bits = '';
  let row = SIZE - 1;
  let direction = -1;
  for (const right of [36, 34, 32, 30, 28, 26, 24, 22, 20, 18, 16, 14, 12, 10, 8, 5, 3, 1]) {
    for (; row >= 0 && row < SIZE; row += direction) {
      for (const column of [right, right - 1]) {
        if (!isReserved(column, row)) bits += read(column, row) ^ Number(isInverted(column, row));
      }
    }
    direction = -direction;
    row += direction;
  }

  const codewords = Array.from({ length: 134 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2));
  assertNoErrors(codewords);

  if (bits.slice(0, 4) !== '0100') throw new Error('Expected byte mode');
  const length = parseInt(bits.slice(4, 12), 2);
  const text = Array.from({ length }, (_, i) => String.fromCharCode(parseInt(bits.slice(12 + i * 8, 20 + i * 8), 2))).join('');
  if (bits.slice(12 + length * 8, 16 + length * 8) !== '0000') throw new Error('Expected an end marker');
  return text;
}

/** A Reed-Solomon codeword without errors is zero at every root of its generator. */
function assertNoErrors(codewords: number[]): void {
  const power: number[] = [];
  for (let i = 0, value = 1; i < 255; i++, value = value & 0x80 ? (value << 1) ^ 0x11d : value << 1) power.push(value);
  const times = (a: number, b: number): number => (a && b ? power[(power.indexOf(a) + power.indexOf(b)) % 255]! : 0);
  for (let root = 0; root < 26; root++) {
    if (codewords.reduce((sum, byte) => times(sum, power[root]!) ^ byte, 0) !== 0) throw new Error('The code contains errors');
  }
}
