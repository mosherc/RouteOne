import type { SpeciesId } from './species';

export const STARTERS = ['BULBASAUR', 'CHARMANDER', 'SQUIRTLE', 'PIKACHU'] as const satisfies readonly SpeciesId[];
export type StarterId = (typeof STARTERS)[number];

export const isStarter = (species: SpeciesId | undefined): species is StarterId =>
  STARTERS.some((starter) => starter === species);

/** What the rival takes after each choice. */
export const RIVAL_STARTERS: Record<StarterId, SpeciesId> = {
  BULBASAUR: 'CHARMANDER',
  CHARMANDER: 'SQUIRTLE',
  SQUIRTLE: 'BULBASAUR',
  PIKACHU: 'EEVEE',
};
