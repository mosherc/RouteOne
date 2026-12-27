import { LOCATIONS } from '../data/locations';
import { MOVES, type MoveId } from '../data/moves';
import type { SpeciesId } from '../data/species';
import { ask, narrate } from '../reply';
import { evolve, nameOf, type Pokemon, refuseEvolution, replaceMove, skipMove } from '../rules/pokemon';
import type { GameState, Line, Scene, SceneHandler, StepResult } from '../types';
import { setOff } from './journey';
import { sayThenPrompt } from './meta';
import { member, prompt } from './prompt';

/** The next thing a Pokémon needs an answer about, or null when nothing is waiting. */
export function nextQuestion({ party }: GameState): Scene | null {
  for (const [index, { pending }] of party.entries()) {
    const [move] = pending?.moves ?? [];
    if (move) return { kind: 'learnMove', index, move };
    if (pending?.evolve) return { kind: 'evolve', index };
  }
  return null;
}

/** Asks whatever the last battle left open, then goes on where the player was heading, or back to the world. */
export function carryOn(state: GameState, lines: Line[]): StepResult {
  const question = nextQuestion(state);
  if (question) return sayThenPrompt({ ...state, scene: question }, ...lines);
  const here = LOCATIONS[state.location];
  const road = here.exits.find(({ direction }) => direction === state.heading);
  if (road) return setOff(state, road, lines);
  if (here.kind === 'city') {
    return sayThenPrompt({ ...state, scene: { kind: 'travel' } }, ...lines);
  }
  const walking = narrate('You start walking again.');
  return sayThenPrompt({ ...state, scene: { kind: 'travel', training: true } }, ...lines, walking);
}

const withMember = (state: GameState, index: number, pokemon: Pokemon): GameState => ({
  ...state,
  party: state.party.map((member, i) => (i === index ? pokemon : member)),
});

const titled = (pokemon: Pokemon) => nameOf(pokemon).replace(/^./, (letter) => letter.toUpperCase());

export const learnMove: SceneHandler<'learnMove'> = (state, { index, move }, input) => {
  const pokemon = member(state, index);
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
    case 'skip':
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

/** Evolves the Pokémon at a place in the party. */
export function evolveAt(state: GameState, index: number, stone?: SpeciesId): { state: GameState; lines: Line[] } {
  const pokemon = member(state, index);
  const evolved = evolve(pokemon, stone);
  const after = nameOf(evolved);
  const learned = evolved.moves.slice(pokemon.moves.length);
  return {
    state: withMember(state, index, evolved),
    lines: [
      { sound: 'caught' },
      narrate(`Congratulations! Your ${nameOf(pokemon)} evolved into ${after}!`),
      ...learned.map(({ id }) => narrate(`${after} learned ${MOVES[id].name}!`)),
    ],
  };
}

export const evolution: SceneHandler<'evolve'> = (state, { index }, input) => {
  const pokemon = member(state, index);
  const before = nameOf(pokemon);
  if (input.type === 'no') {
    return carryOn(withMember(state, index, refuseEvolution(pokemon)), [narrate(`Your ${before} stopped evolving.`)]);
  }
  if (input.type !== 'yes') return null;

  const evolved = evolveAt(state, index);
  return carryOn(evolved.state, evolved.lines);
};
