import { MOVES, type MoveId, type StatusKind } from '../data/moves';
import { SPECIES, type SpeciesId, type Stat } from '../data/species';
import type { Rng } from '../rng';

export type { Stat, StatusKind };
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
  /** Moves that didn't fit, waiting for the player to decide. */
  pending?: { moves: MoveId[] };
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
    moves: [...new Set(SPECIES[species].learnSet.filter((entry) => entry.level <= level).map(({ move }) => move))]
      .slice(-MAX_MOVES)
      .map((id) => ({ id, pp: MOVES[id].pp })),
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

function withPending({ pending: _, ...pokemon }: Pokemon, pending: NonNullable<Pokemon['pending']>): Pokemon {
  return pending.moves.length > 0 ? { ...pokemon, pending } : pokemon;
}

/** Learns moves while there is room. The rest wait for the player to decide. */
export function learn(pokemon: Pokemon, moves: readonly MoveId[]): { pokemon: Pokemon; learned: MoveId[] } {
  const waiting = pokemon.pending?.moves ?? [];
  const known = new Set([...pokemon.moves.map(({ id }) => id), ...waiting]);
  const fresh = [...new Set(moves)].filter((move) => !known.has(move));
  const learned = fresh.slice(0, MAX_MOVES - pokemon.moves.length);
  return {
    pokemon: withPending(
      { ...pokemon, moves: [...pokemon.moves, ...learned.map((id) => ({ id, pp: MOVES[id].pp }))] },
      { ...pokemon.pending, moves: [...waiting, ...fresh.slice(learned.length)] },
    ),
    learned,
  };
}

/** Gives up on a move that was waiting. */
export const skipMove = (pokemon: Pokemon, move: MoveId): Pokemon =>
  withPending(pokemon, {
    ...pokemon.pending,
    moves: (pokemon.pending?.moves ?? []).filter((waiting) => waiting !== move),
  });

export const replaceMove = (pokemon: Pokemon, forgotten: MoveId, move: MoveId): Pokemon =>
  skipMove(
    {
      ...pokemon,
      moves: pokemon.moves.map((known) => (known.id === forgotten ? { id: move, pp: MOVES[move].pp } : known)),
    },
    move,
  );
