import { expect, test } from 'vitest';
import { heal } from '../../src/engine/rules/pokemon';
import { adventure, plain, play, text } from './helpers';

const hurt = [
  plain('BULBASAUR', 5, { hp: 0, moves: [{ id: 'TACKLE', pp: 0 }], status: { kind: 'POISON' } }),
  plain('EEVEE', 5, { hp: 3 }),
];
const city = adventure({ party: hurt, location: 'VIRIDIAN_CITY', lastCity: 'PALLET_TOWN' });

test('the Center restores hp, pp and status, and becomes the last city', () => {
  const { state, reply } = play(city, [{ type: 'visitCenter' }, { type: 'yes' }]);
  expect(state.party).toEqual(hurt.map(heal));
  expect(state.lastCity).toBe('VIRIDIAN_CITY');
  expect(reply.lines).toContainEqual({ sound: 'heal' });
  expect(text(reply)).not.toContain('PC');
});

test('declining changes nothing', () => {
  const { state } = play(city, [{ type: 'visitCenter' }, { type: 'no' }]);
  expect(state.party).toEqual(hurt);
  expect(state.lastCity).toBe('PALLET_TOWN');
});

test.each(['leave', 'goBack'] as const)('%s returns to the city', (type) => {
  const { state } = play(city, [{ type: 'visitCenter' }, { type }]);
  expect(state.scene).toEqual({ kind: 'travel' });
});

test('the player can go straight from the Center to the Mart', () => {
  expect(play(city, [{ type: 'visitCenter' }, { type: 'visitMart' }]).state.scene).toEqual({ kind: 'mart' });
});

test('an unknown place keeps the player in the Center', () => {
  const inside = play(city, [{ type: 'visitCenter' }]).state;
  const { state, reply } = play(inside, [{ type: 'goTo' }]);
  expect(state).toEqual(inside);
  expect(text(reply)).toContain("I don't know that place.");
});
