import { expect, test } from 'vitest';
import { scriptedRng, seededRng } from '../../src/engine/rng';
import { gainExperience } from '../../src/engine/rules/experience';
import { maxHp } from '../../src/engine/rules/pokemon';
import { deepFreeze, plain } from './helpers';

const loser = plain('EEVEE', 5);

test('experience is a*b*L/7 floored, with a bonus for trainer Pokémon', () => {
  const winner = plain('BULBASAUR', 5);
  expect(gainExperience(winner, loser, true, seededRng(1)).gained).toBe(69);
  expect(gainExperience(winner, loser, false, seededRng(1)).gained).toBe(46);
});

test('one win can grant several levels', () => {
  const result = gainExperience(plain('BULBASAUR', 5), plain('IVYSAUR', 10), true, seededRng(1));
  expect(result.gained).toBeGreaterThanOrEqual(218);
  expect(result.levels).toBe(2);
  expect(result.pokemon.level).toBe(7);
});

test('levelling raises current hp by the max hp increase', () => {
  const winner = plain('BULBASAUR', 5, { hp: 4 });
  const { pokemon } = gainExperience(winner, plain('IVYSAUR', 10), true, seededRng(1));
  expect(maxHp(pokemon)).toBeGreaterThan(maxHp(winner));
  expect(pokemon.hp - winner.hp).toBe(maxHp(pokemon) - maxHp(winner));
});

test('new moves wait for an answer when there is no free slot', () => {
  const ivysaur = plain('IVYSAUR', 10);
  const roomy = gainExperience(plain('BULBASAUR', 5), ivysaur, true, seededRng(1));
  expect(roomy.learned).toEqual(['LEECH_SEED']);
  expect(roomy.pokemon.moves.at(-1)).toEqual({ id: 'LEECH_SEED', pp: 10 });

  const four = (['TACKLE', 'GROWL', 'SCRATCH', 'GROWTH'] as const).map((id) => ({ id, pp: 1 }));
  const full = gainExperience(plain('BULBASAUR', 5, { moves: four }), ivysaur, true, seededRng(1));
  expect(full.learned).toEqual([]);
  expect(full.pokemon.moves).toEqual(four);
  expect(full.pokemon.pending).toEqual({ moves: ['LEECH_SEED'] });
  expect(roomy.pokemon).not.toHaveProperty('pending');
});

test('a win adds one to three training points', () => {
  // First value picks the number of points, the rest pick stats: hp, then speed twice.
  const { pokemon } = gainExperience(plain('BULBASAUR', 5), loser, false, scriptedRng([0.99, 0, 0.99, 0.99]));
  expect(pokemon.evs).toMatchObject({ hp: 1, speed: 2, atk: 0 });
});

test('levels stop at 100', () => {
  const { pokemon, levels } = gainExperience(plain('VENUSAUR', 100), plain('VENUSAUR', 100), true, seededRng(1));
  expect(pokemon.level).toBe(100);
  expect(levels).toBe(0);
});

test('inputs are not mutated', () => {
  expect(() =>
    gainExperience(deepFreeze(plain('BULBASAUR', 5)), deepFreeze(plain('IVYSAUR', 10)), true, seededRng(1)),
  ).not.toThrow();
});
