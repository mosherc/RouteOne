import { WELCOME_CENTER, WELCOME_MART } from '../data/dialogue';
import { ITEMS } from '../data/items';
import { type Building, LOCATIONS, type LocationId } from '../data/locations';
import { TRAINER_ACCOSTMENTS, TRAINER_NAMES, VOICE_NAMES, YOUNGSTER_JOEY } from '../data/trainers';
import { ask, clerk, narrate, nurse, rival } from '../reply';
import type { Rng } from '../rng';
import { freshSide } from '../rules/battle';
import { trainerParty, travelEvent, wildEncounter } from '../rules/encounter';
import { nameOf } from '../rules/pokemon';
import type { GameState, Line, SceneHandler, StepResult } from '../types';
import { openBag, useItem } from './bag';
import { battleTrainer, challenge, enterGym } from './challenge';
import { sayThenPrompt } from './meta';
import { exitNames } from './prompt';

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

function findItem(state: GameState, rng: Rng): StepResult {
  const here = LOCATIONS[state.location];
  const item = rng.pick(here.kind === 'route' ? here.items : []);
  return sayThenPrompt(
    { ...state, bag: { ...state.bag, [item]: (state.bag[item] ?? 0) + 1 } },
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

/** Why a trip can't be made, or null when it can. */
function refuseTrip(state: GameState, location: LocationId | undefined): Line | null {
  const here = LOCATIONS[state.location];
  if (!location) return narrate("I don't know that place.");
  if (here.exits.includes(location)) return null;
  return narrate(`You can't go to ${LOCATIONS[location].name} from ${here.name}.`);
}

const hasBuilding = ({ location }: GameState, building: Building) => {
  const here = LOCATIONS[location];
  return here.kind === 'city' && here.buildings.includes(building);
};

function arrive(state: GameState, location: LocationId): StepResult {
  const arrived: GameState = { ...state, location };
  const safely = narrate(`You made it safely to ${LOCATIONS[location].name}.`);
  if (location !== 'ROUTE_22' || state.beaten.includes('RIVAL_22')) return sayThenPrompt(arrived, safely);
  return sayThenPrompt(
    { ...arrived, scene: { kind: 'rivalChallenge' } },
    safely,
    { sound: 'rivalBattle' },
    rival(
      state,
      `Hey, ${state.player.name}! Off to the Pokemon League? Forget it! They won't let you in without badges!`,
    ),
  );
}

export const travel: SceneHandler<'travel'> = (state, scene, input, rng) => {
  const here = LOCATIONS[state.location];
  const whereNext = narrate(`Where would you like to go next? There is ${exitNames(state)}.`);

  switch (input.type) {
    case 'yes':
    case 'leave':
      return ask(state, [whereNext]);
    case 'no':
      return sayThenPrompt(state, narrate('Ok, take your time.'));
    case 'train':
      if (here.kind === 'city') return sayThenPrompt(state, narrate("You can't train here!"));
      return (
        explore(state, rng) ??
        ask(state, [narrate(`You didn't find any pokemon! Say train to keep training, or go to ${exitNames(state)}.`)])
      );
    case 'goTo': {
      const { location } = input;
      const refusal = refuseTrip(state, location);
      if (refusal) return sayThenPrompt(state, refusal);
      if (!location) return null;
      return arrive(state, location);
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
      return hasBuilding(state, 'GYM') ? enterGym(state, rng) : sayThenPrompt(state, narrate('There is no gym here.'));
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
  const refusal = input.type === 'goTo' ? refuseTrip(state, input.location) : null;
  if (refusal) return sayThenPrompt(state, refusal);
  if (input.type === 'gym' && !hasBuilding(state, 'GYM')) return sayThenPrompt(state, narrate('There is no gym here.'));
  return travel({ ...state, scene: { kind: 'travel' } }, { kind: 'travel' }, input, rng);
};

export const rivalChallenge: SceneHandler<'rivalChallenge'> = (state, scene, input, rng) => {
  const passing: GameState = { ...state, scene: { kind: 'travel' } };
  switch (input.type) {
    case 'yes':
    case 'fight':
      return challenge(state, 'RIVAL_22', rng, []);
    case 'no':
    case 'goBack':
    case 'run':
      return sayThenPrompt(passing, rival(state, "Scared? I'll be right here when you grow a spine. Smell ya later!"));
    case 'goTo':
    case 'train':
      return travel(passing, { kind: 'travel' }, input, rng);
    case 'openBag':
      return openBag(state);
    case 'useItem':
      return useItem(state, scene, input, rng);
    default:
      return null;
  }
};
