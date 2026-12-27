import { SPECIES, SPECIES_IDS } from './generated/species';
import { MOVES, type MoveId } from './moves';
import { type PokemonType, TYPE_CHART } from './type-chart';

export { SPECIES, SPECIES_IDS };
export type SpeciesId = (typeof SPECIES_IDS)[number];

export type Stat = 'hp' | 'atk' | 'def' | 'spatk' | 'spdef' | 'speed';

export interface Species {
  name: string;
  /** National Pokédex number. */
  number: number;
  /** In kilograms. */
  weight: number;
  base: Record<Stat, number>;
  baseExp: number;
  types: PokemonType[];
  /** In level order. A move can be listed at more than one level. */
  learnSet: { level: number; move: MoveId }[];
  catchRate: number;
  /** Only evolutions that happen by level. */
  evolves?: { level: number; into: SpeciesId };
  /** What a Moon Stone turns it into. */
  moonStone?: SpeciesId;
}

export function effectiveness(move: MoveId, target: SpeciesId): number {
  return SPECIES[target].types.reduce((total, type) => total * TYPE_CHART[MOVES[move].type][type], 1);
}

/** The lowest level at which this species can exist, given what it evolves from. */
export function minLevel(species: SpeciesId): number {
  const parent = Object.values(SPECIES).find((candidate) => candidate.evolves?.into === species);
  return parent?.evolves?.level ?? 1;
}
