import type { Rng } from './rng';
import { bag } from './scenes/bag';
import { battle } from './scenes/battle';
import { blackout } from './scenes/blackout';
import { box, noBoxHere } from './scenes/box';
import { center } from './scenes/center';
import { evolution, learnMove } from './scenes/growth';
import { askGender, askName, askRivalGender, askRivalName, chooseStarter, story } from './scenes/intro';
import { mart } from './scenes/mart';
import { anywhere, confirmReset, launch, newGame, notUnderstood, resume, startOver } from './scenes/meta';
import { prompt } from './scenes/prompt';
import { challenge, fossil, travel } from './scenes/travel';
import type { GameInput, GameState, Scene, StepResult } from './types';

export { newGame, prompt };

/** Settles words with two meanings by scene. "Withdraw" is both a move and something to do at the box. */
function meant({ kind }: Scene, input: GameInput): GameInput {
  const choosingMove = kind === 'battle' || kind === 'learnMove';
  if (choosingMove && input.type === 'withdraw' && !input.species) return { type: 'move', move: 'WITHDRAW' };
  // Alexa can hear "gym" as a name. The scenes that ask for names keep it.
  const naming = kind === 'askName' || kind === 'askRivalName';
  if (!naming && input.type === 'name' && input.value === 'Jim') return { type: 'gym' };
  const atBox = kind === 'center' || kind === 'box';
  return atBox && input.type === 'move' && input.move === 'WITHDRAW' ? { type: 'withdraw' } : input;
}

function dispatch(state: GameState, heard: GameInput, rng: Rng): StepResult | null {
  const { scene } = state;
  const input = meant(scene, heard);
  switch (scene.kind) {
    case 'askGender':
      return askGender(state, scene, input, rng);
    case 'askName':
      return askName(state, scene, input, rng);
    case 'askRivalName':
      return askRivalName(state, scene, input, rng);
    case 'askRivalGender':
      return askRivalGender(state, scene, input, rng);
    case 'story':
      return story(state, scene, input, rng);
    case 'chooseStarter':
      return chooseStarter(state, scene, input, rng);
    case 'travel':
      return travel(state, scene, input, rng);
    case 'challenge':
      return challenge(state, scene, input, rng);
    case 'fossil':
      return fossil(state, scene, input, rng);
    case 'center':
      return center(state, scene, input, rng);
    case 'box':
      return box(state, scene, input, rng);
    case 'mart':
      return mart(state, scene, input, rng);
    case 'battle':
      return battle(state, scene, input, rng);
    case 'bag':
      return bag(state, scene, input, rng);
    case 'learnMove':
      return learnMove(state, scene, input, rng);
    case 'evolve':
      return evolution(state, scene, input, rng);
    case 'blackout':
      return blackout(state, scene, input, rng);
    case 'resume':
      // Any command that makes sense in the saved scene is also an answer.
      return resume(state, scene, input, rng) ?? dispatch({ ...state, scene: scene.next }, input, rng);
    case 'confirmReset':
      return confirmReset(state, scene, input, rng);
  }
}

/** Plays one input. Pure: the given state is never changed. */
export function step(state: GameState, input: GameInput, rng: Rng): StepResult {
  if (input.type === 'launch') return launch(state, rng);
  if (input.type === 'startOver') return startOver(state, rng);
  return anywhere(state, input) ?? dispatch(state, input, rng) ?? noBoxHere(state, input) ?? notUnderstood(state);
}
