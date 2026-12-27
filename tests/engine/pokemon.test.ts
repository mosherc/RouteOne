import { expect, test } from 'vitest';
import { MOVES } from '../../src/engine/data/moves';
import { seededRng } from '../../src/engine/rng';
import { createPokemon, heal, maxHp, stat } from '../../src/engine/rules/pokemon';
import { deepFreeze, plain } from './helpers';

test('max hp uses the standard formula', () => {
  expect(maxHp(plain('BULBASAUR', 5))).toBe(19);
});

test('other stats use the standard formula', () => {
  expect(stat(plain('BULBASAUR', 5), 'atk')).toBe(9);
});

test('a new Pokémon is at full health with full pp', () => {
  const pokemon = createPokemon('PIKACHU', 5, seededRng(3));
  expect(pokemon.hp).toBe(maxHp(pokemon));
  expect(pokemon.experience).toBe(125);
  expect(pokemon.moves).toEqual((['THUNDER_SHOCK', 'GROWL'] as const).map((id) => ({ id, pp: MOVES[id].pp })));
});

test('a new Pokémon knows only its four latest moves', () => {
  const ids = createPokemon('BULBASAUR', 20, seededRng(3)).moves.map((m) => m.id);
  expect(ids).toEqual(['VINE_WHIP', 'POISON_POWDER', 'SLEEP_POWDER', 'RAZOR_LEAF']);
});

test('heal restores hp, pp and status without changing the original', () => {
  const hurt = deepFreeze(plain('EEVEE', 5, { hp: 1, moves: [{ id: 'SCRATCH', pp: 0 }], status: { kind: 'POISON' } }));
  const healed = heal(hurt);
  expect(healed.hp).toBe(maxHp(hurt));
  expect(healed.moves).toEqual([{ id: 'SCRATCH', pp: 35 }]);
  expect(healed.status).toBeNull();
});

test('a move listed at two levels is known only once', () => {
  const ids = createPokemon('BUTTERFREE', 10, seededRng(3)).moves.map((m) => m.id);
  expect(ids).toEqual(['CONFUSION']);
});
