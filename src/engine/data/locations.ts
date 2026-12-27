import type { BadgeId, SpecialTrainerId } from '../types';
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
  'ROUTE_3',
  'MT_MOON',
  'LOWER_CAVE',
  'ROUTE_4',
  'CERULEAN_CITY',
  'ROUTE_24',
  'ROUTE_25',
] as const;
export type LocationId = (typeof LOCATION_IDS)[number];

export const DIRECTIONS = ['NORTH', 'SOUTH', 'EAST', 'WEST', 'UP', 'DOWN'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export interface Exit {
  direction: Direction;
  to: LocationId;
  /** Helps tell places apart that sound alike. */
  landmark?: string;
  /** The landmark is left out once this trainer is beaten. */
  until?: SpecialTrainerId;
  /** Closed without this badge, and why. */
  needs?: { badge: BadgeId; refusal: string };
  /** Who has to be beaten on the way, in order. */
  guards?: SpecialTrainerId[];
  /** The two fossils lie here, until the player takes one. */
  fossils?: true;
}

export type Building = 'POKEMART' | 'POKECENTER';

export type Location = {
  name: string;
  exits: Exit[];
  buildings?: Building[];
  /** Everyone in the gym, in order. The last is its leader. */
  gym?: SpecialTrainerId[];
  /** Who waits for the player on arriving. */
  greeter?: SpecialTrainerId;
} & (
  | { kind: 'city' }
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

/** Routes 24 and 25 share their wild Pokémon. */
const BY_THE_SEA = { ODDISH: 25, WEEDLE: 20, CATERPIE: 20, PIDGEY: 15, ABRA: 15, KAKUNA: 4, METAPOD: 1 };

export const LOCATIONS: Record<LocationId, Location> = {
  PALLET_TOWN: { name: 'pallet town', kind: 'city', exits: [{ direction: 'NORTH', to: 'ROUTE_1' }] },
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
    greeter: 'RIVAL_22',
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
    buildings: ['POKEMART', 'POKECENTER'],
    gym: ['LIAM', 'BROCK'],
    exits: [
      { direction: 'SOUTH', to: 'VIRIDIAN_FOREST' },
      {
        direction: 'EAST',
        to: 'ROUTE_3',
        needs: {
          badge: 'BOULDER',
          refusal: 'A boy blocks the road east. He only lets trainers through who have beaten Brock at the gym.',
        },
      },
    ],
  },
  ROUTE_3: {
    name: 'route 3',
    kind: 'route',
    exits: [
      { direction: 'WEST', to: 'PEWTER_CITY' },
      { direction: 'NORTH', to: 'MT_MOON' },
    ],
    wild: { SPEAROW: 35, PIDGEY: 30, NIDORAN_M: 14, MANKEY: 10, JIGGLYPUFF: 10, NIDORAN_F: 1 },
    lowestLevel: 3,
    trainerNames: [
      ...['Lass Janice', 'Lass Sally', 'Lass Robin', 'Youngster Ben', 'Youngster Calvin'],
      ...['Bug Catcher Colton', 'Bug Catcher Greg', 'Bug Catcher James'],
    ],
    trainers: 30,
    grass: 85,
    items: ['POTION', 'POKEBALL'],
  },
  MT_MOON: {
    name: 'mount moon',
    kind: 'route',
    buildings: ['POKECENTER'],
    exits: [
      { direction: 'SOUTH', to: 'ROUTE_3' },
      { direction: 'DOWN', to: 'LOWER_CAVE' },
    ],
    wild: { ZUBAT: 69, GEODUDE: 25, PARAS: 5, CLEFAIRY: 1 },
    lowestLevel: 7,
    trainerNames: [
      ...['Hiker Marcos', 'Youngster Josh', 'Lass Miriam', 'Lass Iris', 'Super Nerd Jovan'],
      ...['Bug Catcher Kent', 'Bug Catcher Robby'],
    ],
    trainers: 30,
    grass: 85,
    items: ['POTION', 'POKEBALL', 'MOON_STONE'],
  },
  LOWER_CAVE: {
    name: 'the lower cave',
    kind: 'route',
    exits: [
      { direction: 'UP', to: 'MT_MOON' },
      { direction: 'EAST', to: 'ROUTE_4', guards: ['MOON_ROCKET', 'MIGUEL'], fossils: true },
    ],
    wild: { ZUBAT: 49, GEODUDE: 30, PARAS: 15, CLEFAIRY: 6 },
    lowestLevel: 8,
    trainerNames: ['the Team Rocket grunt'],
    trainers: 20,
    grass: 85,
    items: ['POTION', 'POKEBALL', 'MOON_STONE'],
  },
  ROUTE_4: {
    name: 'route 4',
    kind: 'route',
    exits: [
      { direction: 'WEST', to: 'LOWER_CAVE' },
      { direction: 'EAST', to: 'CERULEAN_CITY' },
    ],
    wild: { SPEAROW: 35, RATTATA: 35, EKANS: 25, MANKEY: 5 },
    lowestLevel: 6,
    trainerNames: ['Lass Crissy'],
    trainers: 10,
    grass: 60,
    items: ['POTION', 'POKEBALL'],
  },
  CERULEAN_CITY: {
    name: 'cerulean city',
    kind: 'city',
    buildings: ['POKEMART', 'POKECENTER'],
    gym: ['LUIS', 'DIANA', 'MISTY'],
    exits: [
      { direction: 'WEST', to: 'ROUTE_4', landmark: 'towards the cave' },
      {
        direction: 'NORTH',
        to: 'ROUTE_24',
        landmark: 'across Nugget Bridge',
        guards: ['RIVAL_CERULEAN', 'CALE', 'ALI', 'TIMMY', 'RELI', 'ETHAN', 'BRIDGE_ROCKET'],
      },
    ],
  },
  ROUTE_24: {
    name: 'route 24',
    kind: 'route',
    exits: [
      { direction: 'SOUTH', to: 'CERULEAN_CITY' },
      { direction: 'EAST', to: 'ROUTE_25' },
    ],
    wild: BY_THE_SEA,
    lowestLevel: 7,
    trainerNames: ['Camper Shane'],
    trainers: 10,
    grass: 60,
    items: ['POTION', 'POKEBALL'],
  },
  ROUTE_25: {
    name: 'route 25',
    kind: 'route',
    exits: [{ direction: 'WEST', to: 'ROUTE_24' }],
    wild: BY_THE_SEA,
    lowestLevel: 8,
    trainerNames: [
      ...['Hiker Franklin', 'Hiker Nob', 'Hiker Wayne', 'Youngster Dan', 'Youngster Chad'],
      ...['Picnicker Kelsey', 'Lass Haley', 'Camper Flint'],
    ],
    trainers: 30,
    grass: 85,
    items: ['POTION', 'POKEBALL', 'SUPER_POTION'],
  },
};
