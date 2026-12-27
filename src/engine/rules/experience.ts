import type { MoveId } from '../data/moves';
import { SPECIES } from '../data/species';
import type { Rng } from '../rng';
import { learn, maxHp, type Pokemon, type Stat } from './pokemon';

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
  share = 1,
): { pokemon: Pokemon; gained: number; levels: number; learned: MoveId[] } {
  const whole = Math.floor(((trainerOwned ? 1.5 : 1) * SPECIES[loser.species].baseExp * loser.level) / 7);
  const gained = Math.floor(whole * share);

  const evs = { ...winner.evs };
  const points = rng.int(1, 3);
  for (let i = 0; i < points; i++) {
    const stat = rng.pick(STATS);
    evs[stat] = Math.min(MAX_EV, evs[stat] + 1);
  }

  const experience = Math.min(MAX_LEVEL ** 3, winner.experience + gained);
  const level = Math.max(winner.level, levelFor(experience));

  const { learnSet, evolves } = SPECIES[winner.species];
  const newMoves = learnSet
    .filter((entry) => entry.level > winner.level && entry.level <= level)
    .map((entry) => entry.move);
  const { pokemon: grown, learned } = learn({ ...winner, evs, experience, level }, newMoves);

  const evolving = level > winner.level && evolves && level >= evolves.level;
  return {
    pokemon: {
      ...grown,
      hp: winner.hp + maxHp(grown) - maxHp(winner),
      ...(evolving && { pending: { moves: grown.pending?.moves ?? [], evolve: true } }),
    },
    gained,
    levels: level - winner.level,
    learned,
  };
}
