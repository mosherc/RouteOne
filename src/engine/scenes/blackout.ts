import { GOODBYE } from '../data/dialogue';
import { LOCATIONS } from '../data/locations';
import { narrate, oak, PAUSE, rival } from '../reply';
import { heal } from '../rules/pokemon';
import type { GameState, SceneHandler } from '../types';
import { sayThenPrompt } from './meta';

/** The money was already lost when the battle ended. */
export const blackout: SceneHandler<'blackout'> = (state, scene, input) => {
  if (input.type === 'no') {
    return { state, reply: { lines: [narrate(GOODBYE)], reprompt: [], end: true } };
  }
  if (input.type !== 'yes') return null;

  const healed: GameState = { ...state, party: state.party.map(heal), scene: { kind: 'travel' } };
  if (!scene.free) {
    return sayThenPrompt(
      { ...healed, location: state.lastCity },
      narrate(`Your nearly dead body was transported back to ${LOCATIONS[state.lastCity].name} by Nurse Joy.`),
      PAUSE,
    );
  }
  const { name } = state.player;
  return sayThenPrompt(
    healed,
    rival(state, 'Yeah! Am I great or what!'),
    PAUSE,
    oak(
      state,
      `Hmm...how disappointing...If you win, you earn prize money, and your Pokemon grow. But if you lose, ${name}, you end up paying prize money...However since you had no warning this time, I'll pay for you. But things won't be this way once you step out these doors. That's why you must strengthen your Pokemon by battling wild Pokemon.`,
    ),
    PAUSE,
    rival(state, `I'll make my Pokemon battle to toughen it up! ${name}! Gramps! Smell ya later!`),
    PAUSE,
  );
};
