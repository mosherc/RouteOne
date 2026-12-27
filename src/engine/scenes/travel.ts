import { WELCOME_CENTER, WELCOME_MART } from '../data/dialogue';
import { ITEMS } from '../data/items';
import { type Building, type Exit, LOCATIONS } from '../data/locations';
import { SPECIAL_TRAINERS } from '../data/special-trainers';
import { TRAINER_ACCOSTMENTS, TRAINER_NAMES, VOICE_NAMES, YOUNGSTER_JOEY } from '../data/trainers';
import { ask, clerk, narrate, nurse } from '../reply';
import type { Rng } from '../rng';
import { freshSide } from '../rules/battle';
import { trainerParty, travelEvent, wildEncounter } from '../rules/encounter';
import { nameOf } from '../rules/pokemon';
import type { GameInput, GameState, Line, SceneHandler, StepResult } from '../types';
import { openBag, useItem } from './bag';
import { challenge as battleSpecial, battleTrainer, enterGym, speak } from './challenge';
import { carryOn } from './growth';
import { setOff, turnBack } from './journey';
import { sayThenPrompt, stopTraining } from './meta';
import { prompt, whereNext } from './prompt';

function meetTrainer(state: GameState, rng: Rng): StepResult {
  const here = LOCATIONS[state.location];
  const name = rng.pick((here.kind === 'route' && here.trainerNames) || TRAINER_NAMES);
  const isJoey = name === 'Joey';
  const voice = isJoey ? YOUNGSTER_JOEY.voice : rng.pick(VOICE_NAMES);
  const said = isJoey ? YOUNGSTER_JOEY.accostment : rng.pick(TRAINER_ACCOSTMENTS);
  const party = trainerParty(state.location, state.party, rng, isJoey ? 'RATTATA' : undefined);
  return battleTrainer(state, { opponentName: name, voice }, party, [{ say: said, voice: { trainer: voice } }]);
}

function meetWild(state: GameState, rng: Rng): StepResult {
  const pokemon = wildEncounter(state.location, state.party, rng);
  return sayThenPrompt(
    {
      ...state,
      scene: {
        kind: 'battle',
        menu: 'main',
        battle: { kind: 'wild', opponentName: 'wild', foe: { party: [pokemon], ...freshSide() }, mine: freshSide() },
      },
    },
    narrate(`Wild level ${pokemon.level} ${nameOf(pokemon)} appeared!`),
  );
}

const keepTraining = (state: GameState): GameState => ({ ...state, scene: { kind: 'travel', training: true } });

function findItem(state: GameState, rng: Rng): StepResult {
  const here = LOCATIONS[state.location];
  const item = rng.pick(here.kind === 'route' ? here.items : []);
  return sayThenPrompt(
    { ...keepTraining(state), bag: { ...state.bag, [item]: (state.bag[item] ?? 0) + 1 } },
    narrate(`You found a ${ITEMS[item].name}! You put it in your bag for safekeeping.`),
  );
}

/** Looks for something to happen on this route. Null when nothing does. */
function explore(state: GameState, rng: Rng): StepResult | null {
  switch (travelEvent(state.location, rng)) {
    case 'trainer':
      return meetTrainer(state, rng);
    case 'wild':
      return meetWild(state, rng);
    case 'item':
      return findItem(state, rng);
    case null:
      return null;
  }
}

type Trip = Extract<GameInput, { type: 'goTo' }>;

/** Where a trip leads, or why it can't be made. */
function planTrip(state: GameState, { location, direction }: Trip): Exit | { refusal: Line } {
  const here = LOCATIONS[state.location];
  // Directions sound less alike than places, so they win.
  const exit = here.exits.find((way) => way.direction === direction) ?? here.exits.find((way) => way.to === location);
  if (exit?.needs && !state.badges.includes(exit.needs.badge)) return { refusal: narrate(exit.needs.refusal) };
  if (exit) return exit;
  if (location) return { refusal: narrate(`You can't go to ${LOCATIONS[location].name} from ${here.name}.`) };
  if (direction) return { refusal: narrate(`You can't go ${direction.toLowerCase()} from ${here.name}.`) };
  return { refusal: narrate("I don't know that place.") };
}

const hasBuilding = ({ location }: GameState, building: Building) =>
  LOCATIONS[location].buildings?.includes(building) ?? false;

const NO_GYM = narrate('There is no gym here.');

export const travel: SceneHandler<'travel'> = (state, scene, input, rng) => {
  const here = LOCATIONS[state.location];
  const moveOn = () => ask(stopTraining(state), [whereNext(state)]);

  switch (input.type) {
    case 'yes':
      return scene.training ? travel(state, scene, { type: 'train' }, rng) : moveOn();
    case 'leave':
      return moveOn();
    case 'no':
      return scene.training ? moveOn() : sayThenPrompt(state, narrate('Ok, take your time.'));
    case 'train':
      if (here.kind === 'city') return sayThenPrompt(state, narrate("You can't train here!"));
      return explore(state, rng) ?? sayThenPrompt(keepTraining(state), narrate("You didn't find any pokemon!"));
    case 'goTo': {
      const trip = planTrip(state, input);
      return 'to' in trip ? setOff(stopTraining(state), trip) : sayThenPrompt(stopTraining(state), trip.refusal);
    }
    case 'heal':
    case 'visitCenter':
      if (!hasBuilding(state, 'POKECENTER')) {
        return sayThenPrompt(state, narrate(`There is no PokieCenter in ${here.name}.`));
      }
      return ask({ ...state, scene: { kind: 'center' } }, [nurse(WELCOME_CENTER)]);
    case 'visitMart':
      if (!hasBuilding(state, 'POKEMART'))
        return sayThenPrompt(state, narrate(`There is no PokieMart in ${here.name}.`));
      return ask({ ...state, scene: { kind: 'mart' } }, [clerk(WELCOME_MART)]);
    case 'gym':
      return here.gym ? enterGym(state, here.gym, rng) : sayThenPrompt(state, NO_GYM);
    case 'openBag':
      return openBag(state);
    case 'useItem':
      return useItem(state, scene, input, rng);
    default:
      return null;
  }
};

/** Steps back outside and does what was asked there. Stays inside if the trip can't be made. */
export const goOutside: SceneHandler<'center' | 'box' | 'mart'> = (state, _scene, input, rng) => {
  if (input.type === 'goTo') {
    const trip = planTrip(state, input);
    if ('refusal' in trip) return sayThenPrompt(state, trip.refusal);
  }
  if (input.type === 'gym' && !LOCATIONS[state.location].gym) return sayThenPrompt(state, NO_GYM);
  return travel({ ...state, scene: { kind: 'travel' } }, { kind: 'travel' }, input, rng);
};

/** Things to do instead of answering whoever or whatever is in the way. */
const instead: SceneHandler<'challenge' | 'fossil'> = (state, scene, input, rng) => {
  switch (input.type) {
    case 'goTo':
    case 'train':
    case 'leave':
    case 'heal':
    case 'visitCenter':
    case 'visitMart':
    case 'gym':
      return travel(turnBack(state), { kind: 'travel' }, input, rng);
    case 'openBag':
      return openBag(state);
    case 'useItem':
      return useItem(state, scene, input, rng);
    default:
      return null;
  }
};

export const challenge: SceneHandler<'challenge'> = (state, scene, input, rng) => {
  const { id } = scene;
  const { greeting, challenge: said, refused } = SPECIAL_TRAINERS[id];
  switch (input.type) {
    case 'yes':
    case 'fight':
      // Without a greeting, the challenge was already heard.
      return battleSpecial(state, id, rng, greeting ? [speak(state, id, said)] : []);
    case 'no':
    case 'goBack':
    case 'run':
      return sayThenPrompt(turnBack(state), refused ? speak(state, id, refused) : narrate('You step back.'));
    default:
      return instead(state, scene, input, rng);
  }
};

export const fossil: SceneHandler<'fossil'> = (state, scene, input, rng) => {
  switch (input.type) {
    case 'fossil': {
      const { fossil: chosen } = input;
      if (!chosen) return ask(state, prompt(state));
      return carryOn({ ...state, fossil: chosen }, [
        { sound: 'caught' },
        narrate(
          `${state.player.name} took the ${chosen.toLowerCase()} fossil! Someone may know what to do with it one day.`,
        ),
      ]);
    }
    case 'yes':
      return ask(state, prompt(state));
    case 'no':
    case 'goBack':
      return sayThenPrompt(turnBack(state), narrate('You leave the fossils where they are, for now.'));
    default:
      return instead(state, scene, input, rng);
  }
};
