import { IMPORTED_MOVE_IDS, IMPORTED_MOVES } from './generated/moves';
import type { PokemonType } from './type-chart';

export const MOVE_IDS = [...IMPORTED_MOVE_IDS, 'STRUGGLE'] as const;
export type MoveId = (typeof MOVE_IDS)[number];

export type StageStat = 'atk' | 'def' | 'spatk' | 'spdef' | 'speed' | 'acc' | 'evasion';
export type StatusKind = 'SLEEP' | 'POISON' | 'PARALYZE' | 'BURN' | 'FREEZE';

/** Chances are percentages. An effect without one always happens. */
export interface Move {
  name: string;
  type: PokemonType;
  category: 'PHYSICAL' | 'SPECIAL' | 'STATUS';
  /** 'weight' means that heavier targets are hit harder. */
  power: number | 'weight';
  /** Null never misses. */
  accuracy: number | null;
  pp: number;
  /** Moves with higher priority go first, whatever the speeds. Usually 0. */
  priority?: number;
  hits?: [min: number, max: number];
  highCritical?: boolean;
  /** Chance that the target loses its turn. */
  flinch?: number;
  /** Stat stages this move changes, and whose. */
  stages?: { target: 'self' | 'opponent'; chance?: number } & Partial<Record<StageStat, number>>;
  inflicts?: { status: StatusKind | 'CONFUSION'; chance?: number };
  /** Drains the opponent every turn, as Leech Seed does. */
  seeds?: boolean;
  /** How much of the damage done heals the user, as a percentage. */
  drains?: number;
  /** How much of its hit points the user gets back, as a percentage. */
  heals?: number;
  /** The user faints, and the target's defense counts for half. */
  faints?: boolean;
  /** Ends a wild battle. */
  flees?: boolean;
}

export const MOVES: Record<MoveId, Move> = {
  ...IMPORTED_MOVES,
  /** Used when every other move is out of pp. */
  STRUGGLE: { name: 'struggle', type: 'NORMAL', category: 'PHYSICAL', power: 50, accuracy: 100, pp: 1 },
};
