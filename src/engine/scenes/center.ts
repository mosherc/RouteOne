import { WELCOME_CENTER } from '../data/dialogue';
import { LOCATIONS } from '../data/locations';
import { ask, narrate, nurse, PAUSE } from '../reply';
import { heal } from '../rules/pokemon';
import type { SceneHandler } from '../types';
import { openBag } from './bag';
import { box } from './box';
import { sayThenPrompt } from './meta';
import { goOutside } from './travel';

const SEE_YOU = nurse('We hope to see you again!');
const WHERE_NOW = narrate(
  'Where would you like to go now? You can say go back to the city, leave, open your box, or heal your pokemon again.',
);

export const center: SceneHandler<'center'> = (state, scene, input, rng) => {
  switch (input.type) {
    case 'yes':
      return ask(
        { ...state, party: state.party.map(heal), lastCity: state.location },
        [
          nurse("Okay, I'll take your Pokemon for a few seconds."),
          { sound: 'heal' },
          nurse("Thank you for waiting. We've restored your Pokemon to full health."),
          SEE_YOU,
          PAUSE,
          WHERE_NOW,
        ],
        [WHERE_NOW],
      );
    case 'no':
      return ask(state, [SEE_YOU, WHERE_NOW], [WHERE_NOW]);
    case 'heal':
    case 'visitCenter':
      return ask(state, [nurse(WELCOME_CENTER)]);
    case 'leave':
    case 'goBack':
      return sayThenPrompt(
        { ...state, scene: { kind: 'travel' } },
        SEE_YOU,
        PAUSE,
        narrate(`You leave the Pokemon Center and now you're back in ${LOCATIONS[state.location].name}.`),
      );
    case 'openBox':
    case 'withdraw':
    case 'deposit':
      return box(state, { kind: 'box', page: 0 }, input, rng);
    case 'openBag':
      return openBag(state);
    case 'goTo':
    case 'gym':
    case 'visitMart':
      return goOutside(state, scene, input, rng);
    default:
      return null;
  }
};
