import { MOVES, type MoveId } from '../data/moves';
import { GYM_FINISHED, SPECIAL_TRAINERS } from '../data/special-trainers';
import type { SpeciesId } from '../data/species';
import type { VoiceName } from '../data/trainers';
import { narrate, rival } from '../reply';
import type { Rng } from '../rng';
import { freshSide } from '../rules/battle';
import { evolvedAt, partyLevels } from '../rules/encounter';
import { createPokemon, nameOf, type Pokemon } from '../rules/pokemon';
import type { GameState, Line, SpecialTrainerId, StepResult } from '../types';
import { sayThenPrompt } from './meta';

const ACE_LEVEL = 14;
const RIVAL_LEVEL = 9;

/** A named trainer's Pokémon. They have their original levels, or keep up with a stronger party. */
export function specialParty(id: SpecialTrainerId, state: GameState, rng: Rng): Pokemon[] {
  const { median, max } = partyLevels(state.party);
  const ace = Math.max(ACE_LEVEL, max);
  const knowing = (species: SpeciesId, level: number, moves: MoveId[]): Pokemon => ({
    ...createPokemon(species, level, rng),
    moves: moves.map((move) => ({ id: move, pp: MOVES[move].pp })),
  });

  switch (id) {
    case 'LIAM':
      return [createPokemon('GEODUDE', ace - 4, rng), createPokemon('SANDSHREW', ace - 3, rng)];
    case 'BROCK':
      return [
        knowing('GEODUDE', ace - 2, ['TACKLE', 'DEFENSE_CURL']),
        knowing('ONIX', ace, ['TACKLE', 'SCREECH', 'ROCK_TOMB']),
      ];
    case 'RIVAL_22': {
      const level = Math.max(RIVAL_LEVEL, median);
      const team: SpeciesId[] = state.rivalStarter ? ['PIDGEY', state.rivalStarter] : ['PIDGEY'];
      return team.map((species) => createPokemon(evolvedAt(species, level), level, rng));
    }
  }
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
export function speak(state: GameState, id: SpecialTrainerId, say: string): Line {
  const { voice } = SPECIAL_TRAINERS[id];
  return voice ? { say, voice: { trainer: voice } } : rival(state, say);
}

export function challenge(state: GameState, id: SpecialTrainerId, rng: Rng, opening: Line[]): StepResult {
  const { name = state.rival.name, voice, challenge: said } = SPECIAL_TRAINERS[id];
  return battleTrainer(
    state,
    { opponentName: name, trainerId: id, ...(voice && { voice }) },
    specialParty(id, state, rng),
    [...opening, speak(state, id, said)],
  );
}

/** Whoever is next in the gym. */
export function enterGym(state: GameState, rng: Rng): StepResult {
  const next = (['LIAM', 'BROCK'] as const).find((id) => !state.beaten.includes(id));
  return next
    ? challenge(state, next, rng, [narrate('You step into the gym.')])
    : sayThenPrompt(state, narrate(GYM_FINISHED));
}
