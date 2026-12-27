import { expect, test } from 'vitest';
import { ITEMS } from '../../src/engine/data/items';
import { LOCATIONS } from '../../src/engine/data/locations';
import { MOVES } from '../../src/engine/data/moves';
import { effectiveness, minLevel, SPECIES } from '../../src/engine/data/species';

test('every link on the map is two-way', () => {
  for (const [id, location] of Object.entries(LOCATIONS)) {
    expect(location.exits.length).toBeGreaterThan(0);
    for (const exit of location.exits) expect(LOCATIONS[exit].exits).toContain(id);
  }
});

test('Viridian City sits between Route 1 and the forest', () => {
  expect(LOCATIONS.VIRIDIAN_CITY.exits).toEqual(['ROUTE_1', 'VIRIDIAN_FOREST']);
});

test('growl lowers the attack of the opponent', () => {
  expect(MOVES.GROWL.stages).toEqual({ target: 'opponent', atk: -1 });
});

test('razor leaf is a damaging move', () => {
  expect(MOVES.RAZOR_LEAF.category).toBe('PHYSICAL');
});

test('evolved species have a minimum level', () => {
  expect(minLevel('BULBASAUR')).toBe(1);
  expect(minLevel('IVYSAUR')).toBe(16);
  expect(minLevel('CHARMELEON')).toBe(16);
  expect(minLevel('CHARIZARD')).toBe(36);
});

test('effectiveness multiplies over both types', () => {
  expect(effectiveness('THUNDER_SHOCK', 'SQUIRTLE')).toBe(2);
  expect(effectiveness('VINE_WHIP', 'CHARIZARD')).toBe(0.25);
});

test('every species knows a move at level 1 and has its own number', () => {
  const all = Object.values(SPECIES);
  for (const species of all) expect(species.learnSet[0]?.level).toBe(1);
  expect(new Set(all.map((s) => s.number)).size).toBe(all.length);
});

test('item names are speakable words', () => {
  expect(ITEMS.SUPER_POTION.name).toBe('super potion');
  expect(ITEMS.FULL_HEAL.name).toBe('full heal');
});
