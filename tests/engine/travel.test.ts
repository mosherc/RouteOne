import { expect, test } from 'vitest';
import type { LocationId } from '../../src/engine/data/locations';
import { scriptedRng, seededRng } from '../../src/engine/rng';
import { step } from '../../src/engine/step';
import type { GameInput } from '../../src/engine/types';
import { adventure, deepFreeze, play, text } from './helpers';

/** A roll that starts the event, a roll that picks it, then enough for whatever follows. */
const rolls = (pick: number) => scriptedRng([0.9, pick, ...Array(40).fill(0.5)]);

test('every location can be reached and left', () => {
  const route: LocationId[] = [
    'ROUTE_1',
    'VIRIDIAN_CITY',
    'ROUTE_22',
    'VIRIDIAN_CITY',
    'ROUTE_2',
    'VIRIDIAN_FOREST',
    'PEWTER_CITY',
    'VIRIDIAN_FOREST',
    'ROUTE_2',
    'VIRIDIAN_CITY',
    'ROUTE_1',
    'PALLET_TOWN',
  ];
  let state = adventure({ location: 'PALLET_TOWN' });
  for (const location of route) {
    const result = step(state, { type: 'goTo', location }, seededRng(1));
    expect(result.state.location).toBe(location);
    expect(text(result.reply)).toContain('You made it safely to');
    state = result.state;
  }
});

test.each([[{ type: 'goTo', location: 'VIRIDIAN_FOREST' }], [{ type: 'goTo' }]] satisfies [GameInput][])(
  'an unknown or distant place changes nothing: %j',
  (input) => {
    const state = deepFreeze(adventure());
    const result = step(state, input, seededRng(1));
    expect(result.state).toEqual(state);
    expect(text(result.reply)).toContain('pallet town or viridian city');
  },
);

test('training can find a trainer', () => {
  const { state, reply } = step(adventure(), { type: 'train' }, rolls(0.05));
  expect(state.scene).toMatchObject({ kind: 'battle', menu: 'main', battle: { kind: 'trainer' } });
  expect(text(reply)).toMatch(/sent out a level \d+ /);
});

test('training can find a wild Pokémon', () => {
  const { state, reply } = step(adventure(), { type: 'train' }, rolls(0.5));
  expect(state.scene).toMatchObject({ kind: 'battle', battle: { kind: 'wild' } });
  expect(text(reply)).toMatch(/^Wild level \d+ (pidgey|rattata) appeared!/);
});

test('training can find an item', () => {
  const before = adventure({ bag: { POTION: 1, POKEBALL: 1 } });
  const { state, reply } = step(before, { type: 'train' }, rolls(0.99));
  const total = (state.bag.POTION ?? 0) + (state.bag.POKEBALL ?? 0);
  expect(total).toBe(3);
  expect(state.scene).toEqual({ kind: 'travel' });
  expect(text(reply)).toMatch(/You found a (potion|pokéball)!/);
});

test('training can find nothing', () => {
  const { state, reply } = step(adventure(), { type: 'train' }, scriptedRng([0.1]));
  expect(state).toEqual(adventure());
  expect(text(reply)).toContain("You didn't find any pokemon!");
});

test('training in a city is refused', () => {
  const state = adventure({ location: 'VIRIDIAN_CITY' });
  const result = step(state, { type: 'train' }, scriptedRng([]));
  expect(result.state).toEqual(state);
  expect(text(result.reply)).toContain("You can't train here!");
});

test('continuing in a city asks where to go', () => {
  const reply = step(adventure({ location: 'VIRIDIAN_CITY' }), { type: 'yes' }, scriptedRng([])).reply;
  expect(text(reply)).toBe('Where would you like to go next? There is route 1, route 22, or route 2.');
});

test('the gym is never mentioned', () => {
  const { reply } = play(adventure(), [{ type: 'goTo', location: 'VIRIDIAN_CITY' }]);
  expect(text(reply)).toContain('go to the PokieMart, go to the PokieCenter, or leave the area');
  expect(text(reply)).not.toMatch(/gym/i);
});

test('places without a Mart or Center say so', () => {
  const state = adventure({ location: 'PALLET_TOWN' });
  for (const type of ['visitMart', 'visitCenter'] as const) {
    const result = step(state, { type }, seededRng(1));
    expect(result.state).toEqual(state);
    expect(text(result.reply)).toMatch(/There is no Pokie(Mart|Center) in pallet town/);
  }
});

test('an empty bag stays closed', () => {
  const result = step(adventure(), { type: 'openBag' }, seededRng(1));
  expect(result.state.scene).toEqual({ kind: 'travel' });
  expect(text(result.reply)).toContain('Your bag is empty!');
});

test('yes to going somewhere new asks where, and never starts a battle', () => {
  const state = adventure();
  const result = step(state, { type: 'yes' }, rolls(0.05));
  expect(result.state).toEqual(state);
  expect(text(result.reply)).toBe('Where would you like to go next? There is pallet town or viridian city.');
});

/** Trainers met by training in a place, by seed. */
const trainersIn = (location: LocationId) =>
  Array.from(
    { length: 1500 },
    (_, seed) => step(adventure({ location }), { type: 'train' }, seededRng(seed)).state,
  ).flatMap(({ scene }) => (scene.kind === 'battle' && scene.battle.kind === 'trainer' ? [scene.battle] : []));

test('the forest has bug catchers', () => {
  const names = new Set(trainersIn('VIRIDIAN_FOREST').map((battle) => battle.opponentName));
  expect([...names].sort()).toEqual(
    ['Anthony', 'Charlie', 'Doug', 'Rick', 'Sammy'].map((name) => `Bug Catcher ${name}`),
  );
});

test('Joey always has just his Rattata', () => {
  const joeys = trainersIn('ROUTE_2').filter((battle) => battle.opponentName === 'Joey');
  expect(joeys.length).toBeGreaterThan(0);
  for (const { foe } of joeys) expect(foe.party.map((p) => p.species)).toEqual(['RATTATA']);
});
