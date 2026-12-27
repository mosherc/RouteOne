import type { SpecialTrainerId } from '../types';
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

export const DIRECTIONS = ['NORTH', 'SOUTH', 'EAST', 'WEST'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export interface Exit {
  direction: Direction;
  to: LocationId;
  /** Helps tell places apart that sound alike. */
  landmark?: string;
  /** The landmark is left out once this trainer is beaten. */
  until?: SpecialTrainerId;
}

export type Building = 'POKEMART' | 'POKECENTER' | 'GYM';

export type Location = { name: string; exits: Exit[] } & (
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
  PALLET_TOWN: { name: 'pallet town', kind: 'city', buildings: [], exits: [{ direction: 'NORTH', to: 'ROUTE_1' }] },
  ROUTE_1: {
    name: 'route 1',
    kind: 'route',
    exits: [
      { direction: 'SOUTH', to: 'PALLET_TOWN' },
      { direction: 'NORTH', to: 'VIRIDIAN_CITY' },
    ],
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
    exits: [
      { direction: 'SOUTH', to: 'ROUTE_1' },
      { direction: 'WEST', to: 'ROUTE_22', landmark: 'where your rival trains', until: 'RIVAL_22' },
      { direction: 'NORTH', to: 'ROUTE_2', landmark: 'towards the forest' },
    ],
  },
  ROUTE_22: {
    name: 'route 22',
    kind: 'route',
    exits: [{ direction: 'EAST', to: 'VIRIDIAN_CITY' }],
    wild: { MANKEY: 45, RATTATA: 45, SPEAROW: 10 },
    lowestLevel: 2,
    trainers: 10,
    grass: 60,
    items: ['POTION', 'POKEBALL'],
  },
  ROUTE_2: {
    name: 'route 2',
    kind: 'route',
    exits: [
      { direction: 'SOUTH', to: 'VIRIDIAN_CITY' },
      { direction: 'NORTH', to: 'VIRIDIAN_FOREST' },
    ],
    wild: { PIDGEY: 45, RATTATA: 45, CATERPIE: 5, WEEDLE: 5 },
    lowestLevel: 2,
    trainers: 10,
    grass: 60,
    items: ['POTION', 'POKEBALL'],
  },
  VIRIDIAN_FOREST: {
    name: 'viridian forest',
    kind: 'route',
    exits: [
      { direction: 'SOUTH', to: 'ROUTE_2' },
      { direction: 'NORTH', to: 'PEWTER_CITY' },
    ],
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
    exits: [{ direction: 'SOUTH', to: 'VIRIDIAN_FOREST' }],
  },
};
