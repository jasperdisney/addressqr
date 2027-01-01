import { keccak256 } from './keccak.ts';

/** Thrown when the input is not an EVM address that is safe to draw. */
export class InvalidAddressError extends Error {
  override readonly name = 'InvalidAddressError';

  /**
   * - `format`: the input is not `0x` followed by 40 hex digits.
   * - `checksum`: the mix of capitals is wrong, which almost always means a typo.
   */
  readonly reason: 'format' | 'checksum';

  constructor(reason: 'format' | 'checksum', message: string) {
    super(message);
    this.reason = reason;
  }
}

/**
 * Checks an EVM address and returns it with its official capitalization (EIP-55).
 *
 * All-lowercase and all-uppercase addresses are accepted and capitalized. A mixed-case address
 * carries a checksum in its capitals, so it must already be right.
 *
 * @throws {InvalidAddressError} if the input is not an address, or its checksum is wrong.
 */
export function checksumAddress(address: string): string {
  const digits = /^0x([0-9a-fA-F]{40})$/.exec(String(address).trim())?.[1];
  if (digits === undefined) {
    throw new InvalidAddressError('format', `Expected 0x followed by 40 hex digits, got "${address}"`);
  }

  const lower = digits.toLowerCase();
  const hash = keccak256(new TextEncoder().encode(lower));
  const checksummed = Array.from(lower, (digit, i) => (parseInt(hash[i]!, 16) >= 8 ? digit.toUpperCase() : digit)).join('');

  const hasChecksum = digits !== lower && digits !== digits.toUpperCase();
  if (hasChecksum && digits !== checksummed) {
    throw new InvalidAddressError('checksum', `The capital letters in "${address}" do not match its checksum. Is there a typo?`);
  }
  return `0x${checksummed}`;
}
