import { MOVES, type MoveId } from '../data/moves';
import { SPECIES } from '../data/species';
import type { Rng } from '../rng';
import { MAX_MOVES, maxHp, type Pokemon, type Stat } from './pokemon';

const MAX_LEVEL = 100;
const MAX_EV = 252;
const STATS: readonly Stat[] = ['hp', 'atk', 'def', 'spatk', 'spdef', 'speed'];

function levelFor(experience: number): number {
  let level = 1;
  while (level < MAX_LEVEL && (level + 1) ** 3 <= experience) level++;
  return level;
}

export function gainExperience(
  winner: Pokemon,
  loser: Pokemon,
  trainerOwned: boolean,
  rng: Rng,
): { pokemon: Pokemon; gained: number; levels: number; learned: MoveId[] } {
  const gained = Math.floor(((trainerOwned ? 1.5 : 1) * SPECIES[loser.species].baseExp * loser.level) / 7);

  const evs = { ...winner.evs };
  const points = rng.int(1, 3);
  for (let i = 0; i < points; i++) {
    const stat = rng.pick(STATS);
    evs[stat] = Math.min(MAX_EV, evs[stat] + 1);
  }

  const experience = Math.min(MAX_LEVEL ** 3, winner.experience + gained);
  const level = Math.max(winner.level, levelFor(experience));

  const known = new Set(winner.moves.map((move) => move.id));
  const learned = SPECIES[winner.species].learnSet
    .filter((entry) => entry.level > winner.level && entry.level <= level && !known.has(entry.move))
    .map((entry) => entry.move)
    .slice(0, MAX_MOVES - winner.moves.length);

  const grown: Pokemon = {
    ...winner,
    evs,
    experience,
    level,
    moves: [...winner.moves, ...learned.map((id) => ({ id, pp: MOVES[id].pp }))],
  };
  return {
    pokemon: { ...grown, hp: winner.hp + maxHp(grown) - maxHp(winner) },
    gained,
    levels: level - winner.level,
    learned,
  };
}
