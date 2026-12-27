import { expect, test } from 'vitest';
import type { LocationId } from '../../src/engine/data/locations';
import { scriptedRng, seededRng } from '../../src/engine/rng';
import { newGame, step } from '../../src/engine/step';
import type { GameInput, GameState } from '../../src/engine/types';
import { adventure, deepFreeze, everyScene, play, text } from './helpers';

const TRAINING = { kind: 'travel', training: true } as const;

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
    expect(text(result.reply)).toContain('You can go south to pallet town or go north to viridian city.');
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
  expect(state.scene).toEqual(TRAINING);
  expect(text(reply)).toMatch(/You found a (potion|pokéball)!/);
});

test('training can find nothing', () => {
  const { state, reply } = step(adventure(), { type: 'train' }, scriptedRng([0.1]));
  expect(state).toEqual(adventure({ scene: TRAINING }));
  expect(text(reply)).toBe("You didn't find any pokemon! Keep training, or move on?");
});

test('training in a city is refused', () => {
  const state = adventure({ location: 'VIRIDIAN_CITY' });
  const result = step(state, { type: 'train' }, scriptedRng([]));
  expect(result.state).toEqual(state);
  expect(text(result.reply)).toContain("You can't train here!");
});

test('continuing in a city asks where to go', () => {
  const reply = step(adventure({ location: 'VIRIDIAN_CITY' }), { type: 'yes' }, scriptedRng([])).reply;
  expect(text(reply)).toBe(
    'Where would you like to go next? You can go south to route 1, go west to route 22, where your rival trains, or go north to route 2, towards the forest.',
  );
});

test('the gym is never mentioned', () => {
  const { reply } = play(adventure(), [{ type: 'goTo', location: 'VIRIDIAN_CITY' }]);
  expect(text(reply)).toContain('go to the PokieMart, go to the PokieCenter, go south to route 1');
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
  expect(text(result.reply)).toBe(
    'Where would you like to go next? You can go south to pallet town or go north to viridian city.',
  );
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

test('a direction leads to the place that lies there', () => {
  const north: GameInput = { type: 'goTo', direction: 'NORTH' };
  const { state } = play(adventure({ location: 'PALLET_TOWN' }), [north, north, north]);
  expect(state.location).toBe('ROUTE_2');
  // Also from inside a building.
  const mart = adventure({ location: 'VIRIDIAN_CITY', scene: { kind: 'mart' } });
  expect(play(mart, [{ type: 'goTo', direction: 'WEST' }]).state.location).toBe('ROUTE_22');
});

test('a direction without a road says so and changes nothing', () => {
  const state = deepFreeze(adventure());
  const result = play(state, [{ type: 'goTo', direction: 'EAST' }]);
  expect(result.state).toEqual(state);
  expect(text(result.reply)).toMatch(/^You can't go east from route 1. You can go south/);
});

test('the rival is only pointed out until beaten', () => {
  const state = adventure({ location: 'VIRIDIAN_CITY', beaten: ['RIVAL_22'] });
  expect(text(play(state, [{ type: 'leave' }]).reply)).toContain('go west to route 22, or go north');
});

test('after training, yes trains on and no or moving on asks where', () => {
  const state = adventure({ scene: TRAINING });
  expect(step(state, { type: 'yes' }, rolls(0.5)).state.scene.kind).toBe('battle');
  for (const type of ['no', 'leave'] as const) {
    const result = play(state, [{ type }]);
    expect(text(result.reply)).toMatch(/^Where would you like to go next\? You can go south/);
    expect(result.state.scene).toEqual({ kind: 'travel' });
  }
});

test.each([[{ type: 'help' }], [{ type: 'goTo' }], [{ type: 'whereAmI' }]] satisfies [GameInput][])(
  'the ways out are told again after training: %j',
  (input) => {
    expect(text(play(adventure({ scene: TRAINING }), [input]).reply)).toContain('You can go south to pallet town');
  },
);

test('asking where I am tells the place and repeats the question', () => {
  const ask = (state: GameState) => play(state, [{ type: 'whereAmI' }]);
  expect(text(ask(adventure()).reply)).toMatch(/^You are at route 1\. You can go south/);
  for (const state of everyScene().filter(({ party }) => party.length > 0)) {
    const result = ask(deepFreeze(state));
    expect(result.state).toEqual(state);
    expect(text(result.reply)).toMatch(/^You are at /);
  }
  expect(text(ask(newGame(seededRng(1))).reply)).not.toContain('You are at');
});

test('a direction settles which of two places was meant', () => {
  const state = adventure({ location: 'VIRIDIAN_CITY' });
  const go = (input: Omit<Extract<GameInput, { type: 'goTo' }>, 'type'>) =>
    play(state, [{ type: 'goTo', ...input }]).state.location;
  expect(go({ direction: 'WEST', location: 'ROUTE_2' })).toBe('ROUTE_22');
  expect(go({ direction: 'EAST', location: 'ROUTE_2' })).toBe('ROUTE_2');
});
