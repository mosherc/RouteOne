import { SPECIES, type SpeciesId } from '../../src/engine/data/species';
import { seededRng } from '../../src/engine/rng';
import type { Pokemon } from '../../src/engine/rules/pokemon';
import { createPokemon } from '../../src/engine/rules/pokemon';

const ZEROS = { hp: 0, atk: 0, def: 0, spatk: 0, spdef: 0, speed: 0 };

/** A Pokémon with no individual variation, so its stats are predictable. */
export function plain(species: SpeciesId, level: number, overrides: Partial<Pokemon> = {}): Pokemon {
  const pokemon = { ...createPokemon(species, level, seededRng(1)), ivs: ZEROS, evs: ZEROS };
  return { ...pokemon, hp: Math.floor((2 * baseHp(species) * level) / 100) + level + 10, ...overrides };
}

const baseHp = (species: SpeciesId) => SPECIES[species].base.hp;

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}
