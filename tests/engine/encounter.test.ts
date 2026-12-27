import { expect, test } from 'vitest';
import { LOCATIONS } from '../../src/engine/data/locations';
import { minLevel, SPECIES, type SpeciesId } from '../../src/engine/data/species';
import { scriptedRng, seededRng } from '../../src/engine/rng';
import { evolvedAt, trainerParty, travelEvent, wildEncounter } from '../../src/engine/rules/encounter';
import { plain } from './helpers';

const ROUTES = ['ROUTE_1', 'ROUTE_22', 'ROUTE_2', 'VIRIDIAN_FOREST'] as const;

/** A species with everything it evolves into by level. */
function line(species: SpeciesId): SpeciesId[] {
  const { evolves } = SPECIES[species];
  return evolves ? [species, ...line(evolves.into)] : [species];
}

test.each(ROUTES)('trainers on %s only use Pokémon from there, evolved when old enough', (route) => {
  const place = LOCATIONS[route];
  if (place.kind !== 'route') throw new Error('unreachable');
  const local = new Set((Object.keys(place.wild) as SpeciesId[]).flatMap(line));
  const rng = seededRng(11);
  for (const level of [5, 20, 40]) {
    for (let i = 0; i < 500; i++) {
      for (const p of trainerParty(route, [plain('BULBASAUR', level)], rng)) {
        expect(local).toContain(p.species);
        expect(p.level).toBeGreaterThanOrEqual(Math.max(minLevel(p.species), place.lowestLevel));
        const next = SPECIES[p.species].evolves;
        if (next) expect(p.level).toBeLessThan(next.level);
      }
    }
  }
});

test('evolvedAt follows the whole line', () => {
  expect(evolvedAt('CATERPIE', 6)).toBe('CATERPIE');
  expect(evolvedAt('CATERPIE', 7)).toBe('METAPOD');
  expect(evolvedAt('CATERPIE', 40)).toBe('BUTTERFREE');
  expect(evolvedAt('PIKACHU', 40)).toBe('PIKACHU');
});

test('a trainer can be limited to one species', () => {
  const party = [plain('BULBASAUR', 5), plain('PIDGEY', 5), plain('MANKEY', 5)];
  for (let seed = 0; seed < 30; seed++) {
    expect(trainerParty('ROUTE_22', party, seededRng(seed), 'RATTATA').map((p) => p.species)).toEqual(['RATTATA']);
  }
});

test('levels follow the party, but never go below the lowest in the area', () => {
  const levels = (route: (typeof ROUTES)[number], level: number) => {
    const rng = seededRng(5);
    const seen = Array.from({ length: 1000 }, () => wildEncounter(route, [plain('EEVEE', level)], rng).level);
    return [Math.min(...seen), Math.max(...seen)];
  };
  expect(levels('ROUTE_1', 20)).toEqual([13, 22]);
  expect(levels('ROUTE_1', 2)).toEqual([2, 2]);
  expect(levels('VIRIDIAN_FOREST', 2)).toEqual([3, 3]);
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

test('wild Pokémon never blow themselves up, whatever level they rise to', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { species, moves } = wildEncounter('MT_MOON', [plain('PIDGEY', 25 + (seed % 60))], seededRng(seed));
    expect(moves.length, species).toBeGreaterThan(0);
    expect(moves.map(({ id }) => id)).not.toEqual(expect.arrayContaining(['SELF_DESTRUCT']));
    expect(moves.map(({ id }) => id)).not.toEqual(expect.arrayContaining(['EXPLOSION']));
  }
});
