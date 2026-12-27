import { expect, test } from 'vitest';
import { scriptedRng, seededRng } from '../../src/engine/rng';

test('the same seed gives the same sequence', () => {
  const a = seededRng(7);
  const b = seededRng(7);
  expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
  expect(seededRng(8).next()).not.toBe(seededRng(7).next());
});

test('int covers its whole range and nothing else', () => {
  const rng = seededRng(1);
  const seen = new Set(Array.from({ length: 500 }, () => rng.int(1, 3)));
  expect([...seen].sort()).toEqual([1, 2, 3]);
});

test('pick returns an item from the list and rejects an empty one', () => {
  expect(scriptedRng([0.99]).pick(['a', 'b'])).toBe('b');
  expect(() => scriptedRng([0]).pick([])).toThrow();
});

test('a scripted rng throws when it runs out', () => {
  const rng = scriptedRng([0.5]);
  expect(rng.next()).toBe(0.5);
  expect(() => rng.next()).toThrow('exhausted');
});
