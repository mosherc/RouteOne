import { MOVES } from '../data/moves';
import { SPECIAL_TRAINERS } from '../data/special-trainers';
import type { VoiceName } from '../data/trainers';
import { narrate, rival } from '../reply';
import type { Rng } from '../rng';
import { freshSide } from '../rules/battle';
import { evolvedAt, partyLevels } from '../rules/encounter';
import { createPokemon, nameOf, type Pokemon } from '../rules/pokemon';
import type { GameState, Line, SpecialTrainerId, StepResult } from '../types';
import { sayThenPrompt } from './meta';
import { nextInGym, trainerName } from './prompt';

/** How close to the party named trainers get outside gyms. Any closer, and training for them wouldn't help. */
const RIVALRY = 0.8;

/** A named trainer's Pokémon. They have their original levels, or keep up with a stronger party. */
export function specialParty(id: SpecialTrainerId, state: GameState, rng: Rng): Pokemon[] {
  const { team, gymLevel } = SPECIAL_TRAINERS[id];
  const { median, max } = partyLevels(state.party);
  const members = team.flatMap(({ species: listed, ...rest }) => {
    const species = listed === 'RIVAL_STARTER' ? state.rivalStarter : listed;
    return species ? [{ ...rest, species }] : [];
  });
  const highest = Math.max(...members.map(({ level }) => level));
  const raised = Math.max(0, gymLevel ? max - gymLevel : Math.floor(median * RIVALRY) - highest);

  return members.map(({ species, level: original, moves }) => {
    const level = original + raised;
    // A gym keeps the Pokémon it is known for.
    const pokemon = createPokemon(raised > 0 && !gymLevel ? evolvedAt(species, level) : species, level, rng);
    return moves ? { ...pokemon, moves: moves.map((move) => ({ id: move, pp: MOVES[move].pp })) } : pokemon;
  });
}

/** Starts a battle with a trainer. */
export function battleTrainer(
  state: GameState,
  trainer: { opponentName: string; voice?: VoiceName; trainerId?: SpecialTrainerId },
  party: Pokemon[],
  opening: Line[],
): StepResult {
  const [first] = party;
  if (!first) throw new Error('A battle needs a Pokémon on both sides');
  return sayThenPrompt(
    {
      ...state,
      scene: {
        kind: 'battle',
        menu: 'main',
        battle: { kind: 'trainer', ...trainer, foe: { party, ...freshSide() }, mine: freshSide() },
      },
    },
    ...opening,
    narrate(`${trainer.opponentName} sent out a level ${first.level} ${nameOf(first)}!`),
  );
}

/** What a named trainer says, in their own voice. */
export function speak(state: GameState, id: SpecialTrainerId, said: string): Line {
  const { voice } = SPECIAL_TRAINERS[id];
  const say = said.replace('{player}', state.player.name);
  return voice ? { say, voice: { trainer: voice } } : rival(state, say);
}

export function challenge(state: GameState, id: SpecialTrainerId, rng: Rng, opening: Line[]): StepResult {
  const { voice } = SPECIAL_TRAINERS[id];
  const trainer = { opponentName: trainerName(state, id), trainerId: id, ...(voice && { voice }) };
  return battleTrainer(state, trainer, specialParty(id, state, rng), opening);
}

/** Whoever is next in the gym here. */
export function enterGym(state: GameState, gym: readonly SpecialTrainerId[], rng: Rng): StepResult {
  const next = nextInGym(state, gym);
  if (next) {
    const opening = [narrate('You step into the gym.'), speak(state, next, SPECIAL_TRAINERS[next].challenge)];
    return challenge(state, next, rng, opening);
  }
  const leader = gym.at(-1);
  if (!leader) throw new Error('A gym needs a leader');
  return sayThenPrompt(
    state,
    narrate(`${trainerName(state, leader)} has nothing left to teach you. Good luck on your journey!`),
  );
}
