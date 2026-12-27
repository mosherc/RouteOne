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
import { rivalChallenge, travel } from './scenes/travel';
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
    case 'rivalChallenge':
      return rivalChallenge(state, scene, input, rng);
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
