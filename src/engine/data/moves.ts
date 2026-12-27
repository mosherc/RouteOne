import type { PokemonType } from './type-chart';

export const MOVE_IDS = [
  'GROWL',
  'TACKLE',
  'SCRATCH',
  'TAIL_WHIP',
  'THUNDER_SHOCK',
  'LEECH_SEED',
  'VINE_WHIP',
  'POISON_POWDER',
  'SLEEP_POWDER',
  'GROWTH',
  'RAZOR_LEAF',
  'SOLAR_BEAM',
  'STRUGGLE',
] as const;
export type MoveId = (typeof MOVE_IDS)[number];

export type StageStat = 'atk' | 'def' | 'spatk' | 'spdef' | 'speed' | 'acc';

export interface Move {
  name: string;
  type: PokemonType;
  category: 'PHYSICAL' | 'SPECIAL' | 'STATUS';
  power: number;
  accuracy: number;
  pp: number;
  /** Stat stages this move changes, and whose. */
  stages?: { target: 'self' | 'opponent' } & Partial<Record<StageStat, number>>;
  inflicts?: 'SLEEP' | 'POISON';
  /** Drains the opponent every turn, as Leech Seed does. */
  seeds?: true;
}

export const MOVES: Record<MoveId, Move> = {
  GROWL: {
    name: 'growl',
    type: 'NORMAL',
    category: 'STATUS',
    power: 0,
    accuracy: 100,
    pp: 40,
    stages: { target: 'opponent', atk: -1 },
  },
  TACKLE: { name: 'tackle', type: 'NORMAL', category: 'PHYSICAL', power: 40, accuracy: 100, pp: 35 },
  SCRATCH: { name: 'scratch', type: 'NORMAL', category: 'PHYSICAL', power: 40, accuracy: 100, pp: 35 },
  TAIL_WHIP: {
    name: 'tail whip',
    type: 'NORMAL',
    category: 'STATUS',
    power: 0,
    accuracy: 100,
    pp: 30,
    stages: { target: 'opponent', def: -1 },
  },
  THUNDER_SHOCK: { name: 'thunder shock', type: 'ELECTRIC', category: 'SPECIAL', power: 40, accuracy: 100, pp: 30 },
  LEECH_SEED: {
    name: 'leech seed',
    type: 'GRASS',
    category: 'STATUS',
    power: 0,
    accuracy: 90,
    pp: 10,
    seeds: true,
  },
  VINE_WHIP: { name: 'vine whip', type: 'GRASS', category: 'PHYSICAL', power: 35, accuracy: 100, pp: 10 },
  POISON_POWDER: {
    name: 'poison powder',
    type: 'POISON',
    category: 'STATUS',
    power: 0,
    accuracy: 75,
    pp: 35,
    inflicts: 'POISON',
  },
  SLEEP_POWDER: {
    name: 'sleep powder',
    type: 'GRASS',
    category: 'STATUS',
    power: 0,
    accuracy: 75,
    pp: 15,
    inflicts: 'SLEEP',
  },
  GROWTH: {
    name: 'growth',
    type: 'NORMAL',
    category: 'STATUS',
    power: 0,
    accuracy: 100,
    pp: 20,
    stages: { target: 'self', spatk: 1 },
  },
  RAZOR_LEAF: { name: 'razor leaf', type: 'GRASS', category: 'PHYSICAL', power: 55, accuracy: 95, pp: 25 },
  SOLAR_BEAM: { name: 'solar beam', type: 'GRASS', category: 'SPECIAL', power: 120, accuracy: 100, pp: 10 },
  /** Used when every other move is out of pp. */
  STRUGGLE: { name: 'struggle', type: 'NORMAL', category: 'PHYSICAL', power: 50, accuracy: 100, pp: 1 },
};
