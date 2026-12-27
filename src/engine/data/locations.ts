import type { ItemId } from './items';
import type { SpeciesId } from './species';

export const LOCATION_IDS = [
  'PALLET_TOWN',
  'ROUTE_1',
  'VIRIDIAN_CITY',
  'ROUTE_22',
  'ROUTE_2',
  'VIRIDIAN_FOREST',
  'PEWTER_CITY',
] as const;
export type LocationId = (typeof LOCATION_IDS)[number];

export type Building = 'POKEMART' | 'POKECENTER' | 'GYM';

export type Location = { name: string; exits: LocationId[] } & (
  | { kind: 'city'; buildings: Building[] }
  | {
      kind: 'route';
      /** Relative chance of meeting each wild species. */
      wild: Partial<Record<SpeciesId, number>>;
      /** Levels follow the party, but never go below this. */
      lowestLevel: number;
      /** Who the trainers here are, if not just anyone. */
      trainerNames?: string[];
      /** Relative chance of a trainer battle and of a wild one. */
      trainers: number;
      grass: number;
      items: ItemId[];
    }
);

export const LOCATIONS: Record<LocationId, Location> = {
  PALLET_TOWN: { name: 'pallet town', kind: 'city', buildings: [], exits: ['ROUTE_1'] },
  ROUTE_1: {
    name: 'route 1',
    kind: 'route',
    exits: ['PALLET_TOWN', 'VIRIDIAN_CITY'],
    wild: { PIDGEY: 50, RATTATA: 50 },
    lowestLevel: 2,
    trainers: 10,
    grass: 60,
    items: ['POTION', 'POKEBALL'],
  },
  VIRIDIAN_CITY: {
    name: 'viridian city',
    kind: 'city',
    buildings: ['POKEMART', 'POKECENTER'],
    exits: ['ROUTE_1', 'ROUTE_22', 'ROUTE_2'],
  },
  ROUTE_22: {
    name: 'route 22',
    kind: 'route',
    exits: ['VIRIDIAN_CITY'],
    wild: { MANKEY: 45, RATTATA: 45, SPEAROW: 10 },
    lowestLevel: 2,
    trainers: 10,
    grass: 60,
    items: ['POTION', 'POKEBALL'],
  },
  ROUTE_2: {
    name: 'route 2',
    kind: 'route',
    exits: ['VIRIDIAN_CITY', 'VIRIDIAN_FOREST'],
    wild: { PIDGEY: 45, RATTATA: 45, CATERPIE: 5, WEEDLE: 5 },
    lowestLevel: 2,
    trainers: 10,
    grass: 60,
    items: ['POTION', 'POKEBALL'],
  },
  VIRIDIAN_FOREST: {
    name: 'viridian forest',
    kind: 'route',
    exits: ['ROUTE_2', 'PEWTER_CITY'],
    wild: { CATERPIE: 40, WEEDLE: 40, KAKUNA: 10, METAPOD: 5, PIKACHU: 5 },
    lowestLevel: 3,
    trainerNames: ['Rick', 'Doug', 'Anthony', 'Charlie', 'Sammy'].map((name) => `Bug Catcher ${name}`),
    trainers: 30,
    grass: 85,
    items: ['POTION', 'POKEBALL', 'FULL_HEAL'],
  },
  PEWTER_CITY: {
    name: 'pewter city',
    kind: 'city',
    buildings: ['POKEMART', 'POKECENTER', 'GYM'],
    exits: ['VIRIDIAN_FOREST'],
  },
};
