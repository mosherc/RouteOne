import { MOVES, type MoveId } from './moves';
import { type PokemonType, TYPE_CHART } from './type-chart';

export const SPECIES_IDS = [
  'BULBASAUR',
  'IVYSAUR',
  'VENUSAUR',
  'CHARMANDER',
  'CHARMELEON',
  'CHARIZARD',
  'SQUIRTLE',
  'WARTORTLE',
  'BLASTOISE',
  'PIDGEY',
  'RATTATA',
  'PIKACHU',
  'EEVEE',
] as const;
export type SpeciesId = (typeof SPECIES_IDS)[number];

export type Stat = 'hp' | 'atk' | 'def' | 'spatk' | 'spdef' | 'speed';

export interface Species {
  name: string;
  /** National Pokédex number. */
  number: number;
  base: Record<Stat, number>;
  baseExp: number;
  types: PokemonType[];
  learnSet: { level: number; move: MoveId }[];
  catchRate: number;
  evolves?: { level: number; into: SpeciesId };
}

export const SPECIES: Record<SpeciesId, Species> = {
  BULBASAUR: {
    name: 'bulbasaur',
    number: 1,
    base: { hp: 45, atk: 49, def: 49, spatk: 65, spdef: 65, speed: 45 },
    baseExp: 64,
    types: ['GRASS', 'POISON'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 3, move: 'GROWL' },
      { level: 7, move: 'LEECH_SEED' },
      { level: 13, move: 'VINE_WHIP' },
      { level: 20, move: 'POISON_POWDER' },
      { level: 27, move: 'RAZOR_LEAF' },
      { level: 34, move: 'GROWTH' },
      { level: 41, move: 'SLEEP_POWDER' },
      { level: 48, move: 'SOLAR_BEAM' },
    ],
    catchRate: 45,
    evolves: { level: 16, into: 'IVYSAUR' },
  },
  IVYSAUR: {
    name: 'ivysaur',
    number: 2,
    base: { hp: 60, atk: 62, def: 63, spatk: 80, spdef: 80, speed: 60 },
    baseExp: 142,
    types: ['GRASS', 'POISON'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 3, move: 'GROWL' },
      { level: 7, move: 'LEECH_SEED' },
      { level: 13, move: 'VINE_WHIP' },
      { level: 22, move: 'POISON_POWDER' },
      { level: 30, move: 'RAZOR_LEAF' },
      { level: 38, move: 'GROWTH' },
      { level: 46, move: 'SLEEP_POWDER' },
      { level: 54, move: 'SOLAR_BEAM' },
    ],
    catchRate: 45,
    evolves: { level: 32, into: 'VENUSAUR' },
  },
  VENUSAUR: {
    name: 'venusaur',
    number: 3,
    base: { hp: 80, atk: 82, def: 83, spatk: 100, spdef: 100, speed: 80 },
    baseExp: 236,
    types: ['GRASS', 'POISON'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 3, move: 'GROWL' },
      { level: 7, move: 'LEECH_SEED' },
      { level: 13, move: 'VINE_WHIP' },
      { level: 22, move: 'POISON_POWDER' },
      { level: 30, move: 'RAZOR_LEAF' },
      { level: 43, move: 'GROWTH' },
      { level: 55, move: 'SLEEP_POWDER' },
      { level: 65, move: 'SOLAR_BEAM' },
    ],
    catchRate: 45,
  },
  CHARMANDER: {
    name: 'charmander',
    number: 4,
    base: { hp: 39, atk: 52, def: 43, spatk: 60, spdef: 50, speed: 65 },
    baseExp: 62,
    types: ['FIRE'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 2, move: 'GROWL' },
    ],
    catchRate: 45,
    evolves: { level: 16, into: 'CHARMELEON' },
  },
  CHARMELEON: {
    name: 'charmeleon',
    number: 5,
    base: { hp: 58, atk: 64, def: 58, spatk: 80, spdef: 65, speed: 80 },
    baseExp: 142,
    types: ['FIRE'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 2, move: 'SCRATCH' },
    ],
    catchRate: 45,
    evolves: { level: 36, into: 'CHARIZARD' },
  },
  CHARIZARD: {
    name: 'charizard',
    number: 6,
    base: { hp: 78, atk: 84, def: 78, spatk: 109, spdef: 85, speed: 100 },
    baseExp: 240,
    types: ['FIRE', 'FLYING'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 2, move: 'SCRATCH' },
    ],
    catchRate: 45,
  },
  SQUIRTLE: {
    name: 'squirtle',
    number: 7,
    base: { hp: 44, atk: 48, def: 65, spatk: 50, spdef: 64, speed: 43 },
    baseExp: 63,
    types: ['WATER'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 4, move: 'TAIL_WHIP' },
    ],
    catchRate: 45,
    evolves: { level: 16, into: 'WARTORTLE' },
  },
  WARTORTLE: {
    name: 'wartortle',
    number: 8,
    base: { hp: 59, atk: 63, def: 80, spatk: 65, spdef: 80, speed: 58 },
    baseExp: 142,
    types: ['WATER'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 4, move: 'TAIL_WHIP' },
    ],
    catchRate: 45,
    evolves: { level: 36, into: 'BLASTOISE' },
  },
  BLASTOISE: {
    name: 'blastoise',
    number: 9,
    base: { hp: 79, atk: 83, def: 100, spatk: 85, spdef: 105, speed: 78 },
    baseExp: 239,
    types: ['WATER'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 4, move: 'TAIL_WHIP' },
    ],
    catchRate: 45,
  },
  PIDGEY: {
    name: 'pidgey',
    number: 16,
    base: { hp: 40, atk: 45, def: 40, spatk: 35, spdef: 35, speed: 56 },
    baseExp: 55,
    types: ['NORMAL', 'FLYING'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 2, move: 'GROWL' },
    ],
    catchRate: 255,
  },
  RATTATA: {
    name: 'rattata',
    number: 19,
    base: { hp: 30, atk: 56, def: 35, spatk: 25, spdef: 35, speed: 72 },
    baseExp: 57,
    types: ['NORMAL'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 3, move: 'GROWL' },
    ],
    catchRate: 255,
  },
  PIKACHU: {
    name: 'Pikachū',
    number: 25,
    base: { hp: 35, atk: 55, def: 33, spatk: 50, spdef: 40, speed: 90 },
    baseExp: 112,
    types: ['ELECTRIC'],
    learnSet: [
      { level: 1, move: 'TACKLE' },
      { level: 2, move: 'THUNDER_SHOCK' },
      { level: 5, move: 'GROWL' },
    ],
    catchRate: 190,
  },
  EEVEE: {
    name: 'eevee',
    number: 133,
    base: { hp: 55, atk: 55, def: 50, spatk: 45, spdef: 65, speed: 55 },
    baseExp: 65,
    types: ['NORMAL'],
    learnSet: [
      { level: 1, move: 'SCRATCH' },
      { level: 2, move: 'GROWL' },
    ],
    catchRate: 45,
  },
};

export function effectiveness(move: MoveId, target: SpeciesId): number {
  return SPECIES[target].types.reduce((total, type) => total * TYPE_CHART[MOVES[move].type][type], 1);
}

/** The lowest level at which this species can exist, given what it evolves from. */
export function minLevel(species: SpeciesId): number {
  const parent = Object.values(SPECIES).find((candidate) => candidate.evolves?.into === species);
  return parent?.evolves?.level ?? 1;
}
