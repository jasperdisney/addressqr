import { createHash } from 'node:crypto';

export const VITALIK = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';

/** Made-up addresses, the same on every run. */
export const sampleAddresses = (count: number): string[] =>
  Array.from({ length: count }, (_, i) => `0x${createHash('sha256').update(`sample ${i}`).digest('hex').slice(0, 40)}`);

/** Awkward ones: every digit repeated 40 times, and the pairs that sit closest together. */
export const REPEATED = [...'0123456789abcdef', '7a', 'c7', '57', 'fd', '8b'].map((digits) => `0x${digits.repeat(40).slice(0, 40)}`);
