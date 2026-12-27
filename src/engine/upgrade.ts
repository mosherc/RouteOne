import { SPECIES, type SpeciesId } from './data/species';
import { RIVAL_STARTERS, STARTERS } from './data/starters';
import type { GameState } from './types';

/** Version 1 had no gym, no named trainers, and no note of the rival's starter. */
type Version1 = Omit<GameState, 'version' | 'badges' | 'beaten' | 'rivalStarter'> & { version: 1 };

const comesFrom = (species: SpeciesId, ancestor: SpeciesId): boolean => {
  const next = SPECIES[ancestor].evolves?.into;
  return species === ancestor || (next !== undefined && comesFrom(species, next));
};

function rivalStarterFor({ party, box }: Version1): SpeciesId | null {
  for (const { species } of [...party, ...box]) {
    const starter = STARTERS.find((candidate) => comesFrom(species, candidate));
    if (starter) return RIVAL_STARTERS[starter];
  }
  return null;
}

/** Brings a saved game up to date. Null when it isn't one this version can read. */
export function upgrade(saved: unknown): GameState | null {
  if (typeof saved !== 'object' || saved === null || !('version' in saved)) return null;
  if (saved.version === 2) return saved as GameState;
  if (saved.version !== 1) return null;
  const old = saved as Version1;
  return { ...old, version: 2, badges: [], beaten: [], rivalStarter: rivalStarterFor(old) };
}
