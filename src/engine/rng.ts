export interface Rng {
  /** A number in [0, 1). */
  next(): number;
  /** An integer from min to max, both included. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

function fromSource(next: () => number): Rng {
  const int = (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min;
  return {
    next,
    int,
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) throw new Error('Cannot pick from an empty list');
      return items[int(0, items.length - 1)] as T;
    },
  };
}

/** Mulberry32: small, fast, and repeatable for a given seed. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return fromSource(() => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

/** Replays the given numbers in order, for tests that need an exact outcome. */
export function scriptedRng(values: readonly number[]): Rng {
  let index = 0;
  return fromSource(() => {
    const value = values[index++];
    if (value === undefined) throw new Error('Scripted rng exhausted');
    return value;
  });
}
