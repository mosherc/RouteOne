import { expect, test } from 'vitest';
import { MOVES } from '../../src/engine/data/moves';
import { seededRng } from '../../src/engine/rng';
import { createPokemon, evolve, heal, maxHp, recallAttacks, stat } from '../../src/engine/rules/pokemon';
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

test('evolving keeps damage taken, status, training and moves', () => {
  const caterpie = plain('CATERPIE', 9, { evs: { ...plain('CATERPIE', 9).evs, hp: 40 }, status: { kind: 'POISON' } });
  const hurt = { ...caterpie, hp: maxHp(caterpie) - 5, pending: { moves: [], evolve: true as const } };
  const metapod = evolve(deepFreeze(hurt));
  expect(metapod).toMatchObject({
    species: 'METAPOD',
    level: 9,
    status: hurt.status,
    evs: hurt.evs,
    moves: expect.arrayContaining(hurt.moves),
  });
  expect(maxHp(metapod) - metapod.hp).toBe(5);
  expect(metapod).not.toHaveProperty('pending');
});

test('a fainted Pokémon is still fainted after evolving', () => {
  expect(evolve(plain('CATERPIE', 9, { hp: 0 })).hp).toBe(0);
});

test('evolving teaches confusion, even when it happens late', () => {
  const ids = (level: number) => evolve(plain('METAPOD', level)).moves.map((move) => move.id);
  expect(ids(10)).toContain('CONFUSION');
  expect(ids(12)).toContain('CONFUSION');
});

test('a move learned by evolving waits when there is no free slot', () => {
  const four = (['TACKLE', 'STRING_SHOT', 'HARDEN', 'GROWL'] as const).map((id) => ({ id, pp: 1 }));
  const butterfree = evolve(plain('METAPOD', 10, { moves: four }));
  expect(butterfree).toMatchObject({ moves: four, pending: { moves: ['CONFUSION'] } });
});

test('a Pokémon that can only harden recalls the attacks from before it evolved', () => {
  const ids = (species: 'KAKUNA' | 'METAPOD' | 'PIDGEY') =>
    recallAttacks(createPokemon(species, 12, seededRng(1))).moves.map((move) => move.id);
  expect(ids('KAKUNA')).toEqual(['HARDEN', 'POISON_STING']);
  expect(ids('METAPOD')).toEqual(['HARDEN', 'TACKLE']);
  const pidgey = createPokemon('PIDGEY', 12, seededRng(1));
  expect(recallAttacks(pidgey)).toEqual(pidgey);
});
