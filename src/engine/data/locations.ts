import type { ItemId } from './items';
import type { SpeciesId } from './species';

export const LOCATION_IDS = ['PALLET_TOWN', 'ROUTE_1', 'VIRIDIAN_CITY', 'VIRIDIAN_FOREST'] as const;
export type LocationId = (typeof LOCATION_IDS)[number];

export type Location = { name: string; exits: LocationId[] } & (
  | { kind: 'city'; buildings: ('POKEMART' | 'POKECENTER')[] }
  | {
      kind: 'route';
      /** Relative chance of meeting each wild species. */
      wild: Partial<Record<SpeciesId, number>>;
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
    trainers: 10,
    grass: 60,
    items: ['POTION', 'POKEBALL'],
  },
  VIRIDIAN_CITY: {
    name: 'viridian city',
    kind: 'city',
    buildings: ['POKEMART', 'POKECENTER'],
    exits: ['ROUTE_1', 'VIRIDIAN_FOREST'],
  },
  VIRIDIAN_FOREST: {
    name: 'viridian forest',
    kind: 'route',
    exits: ['VIRIDIAN_CITY'],
    wild: { PIKACHU: 5 },
    trainers: 30,
    grass: 85,
    items: ['POTION', 'POKEBALL', 'FULL_HEAL'],
  },
};
