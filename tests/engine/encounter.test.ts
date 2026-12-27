import { expect, test } from 'vitest';
import { minLevel } from '../../src/engine/data/species';
import { scriptedRng, seededRng } from '../../src/engine/rng';
import { trainerParty, travelEvent, wildEncounter } from '../../src/engine/rules/encounter';
import { plain } from './helpers';

test('trainers never use a species below its minimum level', () => {
  const rng = seededRng(11);
  for (let i = 0; i < 500; i++) {
    const party = trainerParty([plain('BULBASAUR', 5)], rng);
    expect(party).toHaveLength(1);
    for (const p of party) expect(p.level).toBeGreaterThanOrEqual(minLevel(p.species));
  }
});

test('trainers can use evolved species at high levels', () => {
  const rng = seededRng(11);
  const seen = new Set(Array.from({ length: 300 }, () => trainerParty([plain('VENUSAUR', 50)], rng)[0]?.species));
  expect(seen).toContain('CHARIZARD');
});

test('wild levels are at least 2', () => {
  const rng = seededRng(5);
  for (let i = 0; i < 500; i++) {
    expect(wildEncounter('ROUTE_1', [plain('EEVEE', 2)], rng).level).toBeGreaterThanOrEqual(2);
  }
});

test('wild species come from the route', () => {
  const rng = seededRng(5);
  const seen = new Set(Array.from({ length: 200 }, () => wildEncounter('ROUTE_1', [plain('EEVEE', 5)], rng).species));
  expect([...seen].sort()).toEqual(['PIDGEY', 'RATTATA']);
});

test('travel events follow the chances of the route', () => {
  // Route 1 weighs 10 trainers, 60 grass and 2 items.
  expect(travelEvent('ROUTE_1', scriptedRng([0.39]))).toBeNull();
  expect(travelEvent('ROUTE_1', scriptedRng([0.9, 0.1]))).toBe('trainer');
  expect(travelEvent('ROUTE_1', scriptedRng([0.9, 0.5]))).toBe('wild');
  expect(travelEvent('ROUTE_1', scriptedRng([0.9, 0.99]))).toBe('item');
});

test('nothing happens in a city', () => {
  expect(travelEvent('PALLET_TOWN', scriptedRng([0.9, 0.5]))).toBeNull();
});
