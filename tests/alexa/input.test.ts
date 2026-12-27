import type { LaunchRequest } from 'ask-sdk-model';
import { expect, test } from 'vitest';
import { toInput } from '../../src/alexa/input';
import { intent, intents, slot } from './helpers';

test('launching maps to launch', () => {
  const request: LaunchRequest = { type: 'LaunchRequest', requestId: 'r', timestamp: 't', locale: 'en-US' };
  expect(toInput(request)).toEqual({ type: 'launch' });
});

test('slot values resolve by id', () => {
  const heard = intent(
    'UseItemIntent',
    slot('Item', 'super potions', 'SUPER_POTION'),
    slot('Pokemon', 'evie', 'EEVEE'),
  );
  expect(toInput(heard)).toEqual({ type: 'useItem', item: 'SUPER_POTION', species: 'EEVEE' });
});

test('an unrecognised value is undefined, never passed through', () => {
  expect(toInput(intent('UseItemIntent', slot('Item', 'rare candy')))).toEqual({ type: 'useItem' });
  expect(toInput(intent('ChooseMoveIntent', slot('Move', 'splash')))).toEqual({ type: 'move' });
  expect(toInput(intent('ChooseMoveIntent', slot('Move', 'x', 'NOT_A_MOVE')))).toEqual({ type: 'move' });
});

test('an item used on an unrecognised Pokémon says so', () => {
  const heard = intent('UseItemIntent', slot('Item', 'potion', 'POTION'), slot('Pokemon', 'agumon'));
  expect(toInput(heard)).toEqual({ type: 'useItem', item: 'POTION', species: null });
});

test('an item used without naming a Pokémon leaves it open', () => {
  const unnamed = { name: 'Pokemon', confirmationStatus: 'NONE' as const };
  expect(toInput(intent('UseItemIntent', slot('Item', 'potion', 'POTION'), unnamed))).toEqual({
    type: 'useItem',
    item: 'POTION',
  });
});

test.each([
  ['3', { type: 'quantity', value: 3 }],
  ['?', { type: 'quantity' }],
  ['', { type: 'quantity' }],
])('the number %j is read as %j', (value, expected) => {
  const number = { name: 'Quantity', value, confirmationStatus: 'NONE' as const };
  expect(toInput(intent('ChooseNumberIntent', number))).toEqual(expected);
});

test('a fossil and a way down are heard', () => {
  expect(toInput(intent('FossilIntent', slot('Fossil', 'the helix', 'HELIX')))).toEqual({
    type: 'fossil',
    fossil: 'HELIX',
  });
  expect(toInput(intent('FossilIntent', slot('Fossil', 'x')))).toEqual({ type: 'fossil' });
  expect(toInput(intent('DirectionIntent', slot('Direction', 'down', 'DOWN')))).toEqual({
    type: 'goTo',
    direction: 'DOWN',
  });
});

test('names are taken as spoken', () => {
  const name = { name: 'Name', value: 'colin', confirmationStatus: 'NONE' as const };
  expect(toInput(intent('NameIntent', name))).toEqual({ type: 'name', value: 'Colin' });
});

test('every intent in the model is understood, except the fallback', () => {
  for (const { name } of intents) {
    const { type } = toInput(intent(name));
    if (name === 'AMAZON.FallbackIntent') expect(type).toBe('unknown');
    else expect(type, name).not.toBe('unknown');
  }
});

test('an intent outside the model is unknown', () => {
  expect(toInput(intent('SomethingElse'))).toEqual({ type: 'unknown' });
});

test('the gym and box commands are understood', () => {
  expect(toInput(intent('GymIntent'))).toEqual({ type: 'gym' });
  expect(toInput(intent('BoxIntent'))).toEqual({ type: 'openBox' });
  expect(toInput(intent('AMAZON.NextIntent'))).toEqual({ type: 'next' });
  const pidgey = slot('Pokemon', 'pidgey', 'PIDGEY');
  expect(toInput(intent('WithdrawIntent', pidgey))).toEqual({ type: 'withdraw', species: 'PIDGEY' });
  expect(toInput(intent('DepositIntent', pidgey))).toEqual({ type: 'deposit', species: 'PIDGEY' });
  expect(toInput(intent('DepositIntent'))).toEqual({ type: 'deposit' });
});

test('a trip can name a direction, a place or both', () => {
  const north = slot('Direction', 'north', 'NORTH');
  expect(toInput(intent('DirectionIntent', north))).toEqual({ type: 'goTo', direction: 'NORTH' });
  expect(toInput(intent('ChooseLocationIntent', north, slot('Location', 'route two', 'ROUTE_2')))).toEqual({
    type: 'goTo',
    direction: 'NORTH',
    location: 'ROUTE_2',
  });
});
