import { expect, test } from 'vitest';
import type { ItemId } from '../../src/engine/data/items';
import { seededRng } from '../../src/engine/rng';
import { attemptCatch } from '../../src/engine/rules/capture';
import type { Pokemon } from '../../src/engine/rules/pokemon';
import { plain } from './helpers';

function catchRate(target: Pokemon, ball: ItemId = 'POKEBALL') {
  const rng = seededRng(9);
  let caught = 0;
  for (let i = 0; i < 5000; i++) if (attemptCatch(target, ball, rng).caught) caught++;
  return caught / 5000;
}

test('weakened targets are easier to catch', () => {
  expect(catchRate(plain('EEVEE', 20, { hp: 1 }))).toBeGreaterThan(2 * catchRate(plain('EEVEE', 20)));
});

test('sleeping targets and better balls help', () => {
  const plainRate = catchRate(plain('EEVEE', 20));
  expect(catchRate(plain('EEVEE', 20, { status: { kind: 'SLEEP', turns: 2 } }))).toBeGreaterThan(plainRate);
  expect(catchRate(plain('EEVEE', 20), 'ULTRA_BALL')).toBeGreaterThan(plainRate);
});

test('a master ball always catches', () => {
  expect(attemptCatch(plain('EEVEE', 20), 'MASTER_BALL', seededRng(1))).toEqual({ caught: true, shakes: 4 });
  expect(catchRate(plain('EEVEE', 20), 'MASTER_BALL')).toBe(1);
});

test('a miss reports zero to three shakes', () => {
  const rng = seededRng(2);
  const shakes = new Set<number>();
  for (let i = 0; i < 2000; i++) {
    const result = attemptCatch(plain('EEVEE', 20), 'POKEBALL', rng);
    if (!result.caught) shakes.add(result.shakes);
    else expect(result.shakes).toBe(4);
  }
  expect([...shakes].sort()).toEqual([0, 1, 2, 3]);
});
