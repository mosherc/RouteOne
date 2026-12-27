import { SPECIES, type SpeciesId } from './data/species';
import { RIVAL_STARTERS, STARTERS } from './data/starters';
import type { GameState, Scene } from './types';

/** Version 2 had a scene of its own for the rival on Route 22. */
type Version2 = Omit<GameState, 'version'> & { version: 2 };

/** Version 1 had no gym, no named trainers, and no note of the rival's starter. */
type Version1 = Omit<Version2, 'version' | 'badges' | 'beaten' | 'rivalStarter'> & { version: 1 };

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

function renamed(scene: Scene | { kind: 'rivalChallenge' }): Scene {
  switch (scene.kind) {
    case 'rivalChallenge':
      return { kind: 'challenge', id: 'RIVAL_22' };
    case 'bag':
      return { ...scene, from: renamed(scene.from) };
    case 'resume':
    case 'confirmReset':
      return { ...scene, next: renamed(scene.next) };
    default:
      return scene;
  }
}

const fromVersion2 = (old: Version2): GameState => ({ ...old, version: 3, scene: renamed(old.scene) });

/** Brings a saved game up to date. Null when it isn't one this version can read. */
export function upgrade(saved: unknown): GameState | null {
  if (typeof saved !== 'object' || saved === null || !('version' in saved)) return null;
  switch (saved.version) {
    case 3:
      return saved as GameState;
    case 2:
      return fromVersion2(saved as Version2);
    case 1: {
      const old = saved as Version1;
      return fromVersion2({ ...old, version: 2, badges: [], beaten: [], rivalStarter: rivalStarterFor(old) });
    }
    default:
      return null;
  }
}
