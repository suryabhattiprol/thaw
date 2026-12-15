/** Hardness value 0 means rock. 1 to 3 are ice hardness. */
export type Hardness = 0 | 1 | 2 | 3;

/** Daily twist rule changes to how heat travels. Absent means the normal rules. */
export interface Rules {
  /** heat also spreads to the 4 diagonal neighbours */
  diagonal?: boolean;
  /** wind direction: moving with the wind costs 1 hour less (never under 1), against it 1 hour more */
  wind?: 'E' | 'W' | 'N' | 'S';
  /** if set, rocks are not solid: heat crosses a rock in this many hours */
  rockCost?: number;
  /** thick ice (3 dots) blocks heat like rock */
  thickBlocks?: boolean;
}

export interface Board {
  size: number;
  /** row-major, length size*size */
  hardness: Hardness[];
  rules?: Rules;
}

/** A set of cells stored as two 32-bit words (supports up to 64 cells). */
export interface Mask {
  lo: number;
  hi: number;
}

export const EMPTY: Mask = { lo: 0, hi: 0 };

export const idx = (size: number, r: number, c: number) => r * size + c;
export const rowOf = (size: number, i: number) => Math.floor(i / size);
export const colOf = (size: number, i: number) => i % size;

export function neighbours(size: number, i: number): number[] {
  const r = rowOf(size, i);
  const c = colOf(size, i);
  const out: number[] = [];
  if (r > 0) out.push(i - size);
  if (r < size - 1) out.push(i + size);
  if (c > 0) out.push(i - 1);
  if (c < size - 1) out.push(i + 1);
  return out;
}

export function maskWith(m: Mask, i: number): Mask {
  return i < 32 ? { lo: (m.lo | (1 << i)) >>> 0, hi: m.hi } : { lo: m.lo, hi: (m.hi | (1 << (i - 32))) >>> 0 };
}

export function maskHas(m: Mask, i: number): boolean {
  return i < 32 ? ((m.lo >>> i) & 1) === 1 : ((m.hi >>> (i - 32)) & 1) === 1;
}

export function maskOr(a: Mask, b: Mask): Mask {
  return { lo: (a.lo | b.lo) >>> 0, hi: (a.hi | b.hi) >>> 0 };
}

export function maskEq(a: Mask, b: Mask): boolean {
  return a.lo === b.lo && a.hi === b.hi;
}

/** true when every bit of a is also set in b */
export function maskSubset(a: Mask, b: Mask): boolean {
  return ((a.lo & ~b.lo) >>> 0) === 0 && ((a.hi & ~b.hi) >>> 0) === 0;
}

export function popcount32(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24);
}

export function maskCount(m: Mask): number {
  return popcount32(m.lo) + popcount32(m.hi);
}

export function maskXorCount(a: Mask, b: Mask): number {
  return popcount32((a.lo ^ b.lo) >>> 0) + popcount32((a.hi ^ b.hi) >>> 0);
}

export function maskFromCells(cells: Iterable<number>): Mask {
  let m = EMPTY;
  for (const i of cells) m = maskWith(m, i);
  return m;
}

export function maskCells(m: Mask, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (maskHas(m, i)) out.push(i);
  return out;
}
