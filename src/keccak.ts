/**
 * Keccak-256, the hash Ethereum uses. It is not SHA3-256: the two differ in one padding byte, so
 * the Web Crypto API and `node:crypto` cannot stand in for it.
 */

/** Bytes absorbed per round of the sponge. */
const RATE = 136;
const LANE = (1n << 64n) - 1n;

const ROUND_CONSTANTS = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];

const rotateLeft = (lane: bigint, bits: number): bigint =>
  bits === 0 ? lane : ((lane << BigInt(bits)) | (lane >> BigInt(64 - bits))) & LANE;

/** Keccak-f[1600]: scrambles the 25 lanes of the state in place. */
function permute(state: bigint[]): void {
  for (const constant of ROUND_CONSTANTS) {
    // Theta: mix each column into its neighbors.
    const parity = [0, 1, 2, 3, 4].map(
      (x) => state[x]! ^ state[x + 5]! ^ state[x + 10]! ^ state[x + 15]! ^ state[x + 20]!,
    );
    for (let i = 0; i < 25; i++) {
      state[i]! ^= parity[(i + 4) % 5]! ^ rotateLeft(parity[(i + 1) % 5]!, 1);
    }

    // Rho and pi: rotate the lanes and move them around.
    let [x, y] = [1, 0];
    let moving = state[1]!;
    for (let step = 1; step <= 24; step++) {
      [x, y] = [y, (2 * x + 3 * y) % 5];
      const target = x + 5 * y;
      const rotation = ((step * (step + 1)) / 2) % 64;
      [moving, state[target]] = [state[target]!, rotateLeft(moving, rotation)];
    }

    // Chi: the only non-linear step.
    for (let row = 0; row < 25; row += 5) {
      const lanes = state.slice(row, row + 5);
      for (let i = 0; i < 5; i++) {
        state[row + i] = lanes[i]! ^ (~lanes[(i + 1) % 5]! & LANE & lanes[(i + 2) % 5]!);
      }
    }

    // Iota: break the symmetry between rounds.
    state[0]! ^= constant;
  }
}

/** Returns the Keccak-256 hash of `message` as 64 lowercase hex digits. */
export function keccak256(message: Uint8Array): string {
  const padded = new Uint8Array((Math.floor(message.length / RATE) + 1) * RATE);
  padded.set(message);
  padded[message.length]! ^= 0x01;
  padded[padded.length - 1]! ^= 0x80;

  const state = new Array<bigint>(25).fill(0n);
  const view = new DataView(padded.buffer);
  for (let block = 0; block < padded.length; block += RATE) {
    for (let lane = 0; lane < RATE / 8; lane++) {
      state[lane]! ^= view.getBigUint64(block + lane * 8, true);
    }
    permute(state);
  }

  const hash = new DataView(new ArrayBuffer(32));
  for (let lane = 0; lane < 4; lane++) hash.setBigUint64(lane * 8, state[lane]!, true);
  return Array.from(new Uint8Array(hash.buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
