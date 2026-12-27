import { MOVES, type MoveId } from '../data/moves';
import { SPECIES, type SpeciesId, type Stat } from '../data/species';
import type { Rng } from '../rng';

export type { Stat };
export type StatusKind = 'SLEEP' | 'POISON' | 'PARALYZE' | 'BURN' | 'FREEZE';
export const MAX_MOVES = 4;

export interface Pokemon {
  species: SpeciesId;
  level: number;
  experience: number;
  hp: number;
  ivs: Record<Stat, number>;
  evs: Record<Stat, number>;
  moves: { id: MoveId; pp: number }[];
  /** `turns` counts down while asleep. */
  status: { kind: StatusKind; turns?: number } | null;
}

export function createPokemon(species: SpeciesId, level: number, rng: Rng): Pokemon {
  const iv = () => rng.int(0, 31);
  const pokemon: Pokemon = {
    species,
    level,
    experience: level ** 3,
    hp: 0,
    ivs: { hp: iv(), atk: iv(), def: iv(), spatk: iv(), spdef: iv(), speed: iv() },
    evs: { hp: 0, atk: 0, def: 0, spatk: 0, spdef: 0, speed: 0 },
    moves: SPECIES[species].learnSet
      .filter((entry) => entry.level <= level)
      .slice(-MAX_MOVES)
      .map(({ move }) => ({ id: move, pp: MOVES[move].pp })),
    status: null,
  };
  return { ...pokemon, hp: maxHp(pokemon) };
}

export function stat(pokemon: Pokemon, name: Stat): number {
  const { level, ivs, evs, species } = pokemon;
  const scaled = Math.floor(((2 * SPECIES[species].base[name] + ivs[name] + Math.floor(evs[name] / 4)) * level) / 100);
  return name === 'hp' ? scaled + level + 10 : scaled + 5;
}

export const maxHp = (pokemon: Pokemon): number => stat(pokemon, 'hp');

export const nameOf = (pokemon: Pokemon): string => SPECIES[pokemon.species].name;

export function heal(pokemon: Pokemon): Pokemon {
  return {
    ...pokemon,
    hp: maxHp(pokemon),
    moves: pokemon.moves.map(({ id }) => ({ id, pp: MOVES[id].pp })),
    status: null,
  };
}
