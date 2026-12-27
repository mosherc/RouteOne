import type { Rng } from './rng';
import { center } from './scenes/center';
import { askGender, askName, askRivalGender, askRivalName, chooseStarter, story } from './scenes/intro';
import { mart } from './scenes/mart';
import { anywhere, beginNewGame, newGame, notUnderstood } from './scenes/meta';
import { prompt } from './scenes/prompt';
import { travel } from './scenes/travel';
import type { GameInput, GameState, StepResult } from './types';

export { newGame, prompt };

function dispatch(state: GameState, input: GameInput, rng: Rng): StepResult | null {
  const { scene } = state;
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
    case 'center':
      return center(state, scene, input, rng);
    case 'mart':
      return mart(state, scene, input, rng);
    default:
      return null;
  }
}

/** Plays one input. Pure: the given state is never changed. */
export function step(state: GameState, input: GameInput, rng: Rng): StepResult {
  if (input.type === 'launch' || input.type === 'startOver') return beginNewGame(rng);
  return anywhere(state, input) ?? dispatch(state, input, rng) ?? notUnderstood(state);
}
