import { expect, test } from 'vitest';
import type { GameInput } from '../../src/engine/types';
import { adventure, play, text } from './helpers';

const inMart = (money: number) => adventure({ money, location: 'VIRIDIAN_CITY', scene: { kind: 'mart' } });

test('buying with exact money works', () => {
  const { state, reply } = play(inMart(1000), [
    { type: 'buy', item: 'POTION' },
    { type: 'quantity', value: 5 },
    { type: 'yes' },
  ]);
  expect(state.money).toBe(0);
  expect(state.bag).toEqual({ POTION: 5 });
  expect(state.scene).toEqual({ kind: 'mart' });
  expect(text(reply)).toContain('Thank you for your purchase!');
});

test('buying with a quantity skips the quantity question', () => {
  const { state, reply } = play(inMart(1000), [{ type: 'buy', item: 'POKEBALL', quantity: 2 }]);
  expect(state.scene).toEqual({ kind: 'mart', item: 'POKEBALL', quantity: 2 });
  expect(text(reply)).toBe('2 pokéballs will cost you 400 PokieDollars. Say yes to confirm your order!');
});

test.each([0, -1, 1.5, 100, undefined])('a quantity of %s takes no money', (value) => {
  const inputs: GameInput[] = [{ type: 'buy', item: 'POTION' }, { type: 'quantity', value }, { type: 'yes' }];
  const { state } = play(inMart(100000), inputs);
  expect(state.money).toBe(100000);
  expect(state.bag).toEqual({});
  expect(state.scene).toEqual({ kind: 'mart', item: 'POTION' });
  expect(text(play(inMart(100000), inputs).reply)).toContain('How many would you like to buy?');
});

test('a bad quantity said with the item asks how many', () => {
  const { state } = play(inMart(1000), [{ type: 'buy', item: 'POTION', quantity: 0 }]);
  expect(state.scene).toEqual({ kind: 'mart', item: 'POTION' });
});

test('too little money keeps money and bag unchanged', () => {
  const { state, reply } = play(inMart(999), [{ type: 'buy', item: 'POTION', quantity: 5 }]);
  expect(text(reply)).toContain("You don't have enough money!");
  const after = play(state, [{ type: 'yes' }]).state;
  expect(after.money).toBe(999);
  expect(after.bag).toEqual({});
});

test('an unrecognised item lists what is for sale', () => {
  const { state, reply } = play(inMart(999), [{ type: 'buy' }]);
  expect(state.scene).toEqual({ kind: 'mart' });
  expect(text(reply)).toContain('potions, super potions');
});

test('an order can be cancelled', () => {
  const { state } = play(inMart(999), [{ type: 'buy', item: 'POTION', quantity: 1 }, { type: 'no' }]);
  expect(state.scene).toEqual({ kind: 'mart' });
  expect(state.money).toBe(999);
});

test('leaving returns to the city', () => {
  const { state, reply } = play(inMart(0), [{ type: 'leave' }]);
  expect(state.scene).toEqual({ kind: 'travel' });
  expect(text(reply)).toContain("now you're back in viridian city");
});

test('asking about money keeps the current order', () => {
  const { state, reply } = play(inMart(1234), [{ type: 'buy', item: 'POTION' }, { type: 'askMoney' }]);
  expect(text(reply)).toContain('You have 1234 PokieDollars.');
  expect(state.scene).toEqual({ kind: 'mart', item: 'POTION' });
});

test.each([0, 100, undefined])('a quantity of %s is told the limit', (value) => {
  const { reply } = play(inMart(1000), [
    { type: 'buy', item: 'POTION' },
    { type: 'quantity', value },
  ]);
  expect(text(reply)).toContain('from 1 to 99');
});

test('naming an item without a quantity is not told off', () => {
  expect(text(play(inMart(1000), [{ type: 'buy', item: 'POTION' }]).reply)).not.toContain('from 1 to 99');
});

test('an unrecognised item keeps the pending order', () => {
  const ordered = play(inMart(1000), [{ type: 'buy', item: 'POTION', quantity: 2 }]).state;
  const { state, reply } = play(ordered, [{ type: 'buy' }]);
  expect(state).toEqual(ordered);
  expect(text(reply)).toContain("I don't sell that");
  expect(text(reply)).toContain('2 potions will cost you 400');
});

test.each([{ type: 'goTo' }, { type: 'goTo', location: 'PALLET_TOWN' }] satisfies GameInput[])(
  'a place that cannot be reached keeps the player in the Mart: %j',
  (input) => {
    const { state } = play(inMart(1000), [input]);
    expect(state).toEqual(inMart(1000));
  },
);

test('the Mart does not sell moon stones', () => {
  const asked = play(inMart(100000), [{ type: 'askStock' }]);
  expect(text(asked.reply)).not.toContain('moon stone');
  const { state, reply } = play(inMart(100000), [{ type: 'buy', item: 'MOON_STONE', quantity: 1 }, { type: 'yes' }]);
  expect(state.bag).toEqual({});
  expect(state.money).toBe(100000);
  expect(text(reply)).not.toContain('Thank you');
});
