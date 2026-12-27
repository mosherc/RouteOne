import { LOCATIONS } from '../data/locations';
import { MOVES, type MoveId } from '../data/moves';
import { ask, narrate } from '../reply';
import { nameOf, type Pokemon, replaceMove, skipMove } from '../rules/pokemon';
import type { GameState, Line, Scene, SceneHandler, StepResult } from '../types';
import { sayThenPrompt } from './meta';
import { prompt } from './prompt';

/** The next thing a Pokémon needs an answer about, or null when nothing is waiting. */
export function nextQuestion({ party }: GameState): Scene | null {
  for (const [index, { pending }] of party.entries()) {
    const [move] = pending?.moves ?? [];
    if (move) return { kind: 'learnMove', index, move };
  }
  return null;
}

/** Asks whatever the last battle left open, then goes back to the world. */
export function carryOn(state: GameState, lines: Line[]): StepResult {
  const question = nextQuestion(state);
  if (question) return sayThenPrompt({ ...state, scene: question }, ...lines);
  const walking =
    LOCATIONS[state.location].kind === 'route' ? [narrate('You start walking along the route again.')] : [];
  return sayThenPrompt({ ...state, scene: { kind: 'travel' } }, ...lines, ...walking);
}

const withMember = (state: GameState, index: number, pokemon: Pokemon): GameState => ({
  ...state,
  party: state.party.map((member, i) => (i === index ? pokemon : member)),
});

const titled = (pokemon: Pokemon) => nameOf(pokemon).replace(/^./, (letter) => letter.toUpperCase());

export const learnMove: SceneHandler<'learnMove'> = (state, { index, move }, input) => {
  const pokemon = state.party[index];
  if (!pokemon) throw new Error(`No Pokémon at ${index}`);
  const learn = (forgotten: MoveId) =>
    carryOn(withMember(state, index, replaceMove(pokemon, forgotten, move)), [
      narrate(`1, 2, and poof! ${titled(pokemon)} forgot ${MOVES[forgotten].name}, and learned ${MOVES[move].name}!`),
    ]);
  const skip = () =>
    carryOn(withMember(state, index, skipMove(pokemon, move)), [
      narrate(`${titled(pokemon)} did not learn ${MOVES[move].name}.`),
    ]);

  switch (input.type) {
    case 'no':
    case 'goBack':
      return skip();
    case 'move':
      if (input.move === move) return skip();
      if (input.move && pokemon.moves.some(({ id }) => id === input.move)) return learn(input.move);
      return ask(state, prompt(state));
    default:
      return null;
  }
};
