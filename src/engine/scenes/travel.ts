import { WELCOME_CENTER, WELCOME_MART } from '../data/dialogue';
import { ITEMS } from '../data/items';
import { LOCATIONS, type LocationId } from '../data/locations';
import { TRAINER_ACCOSTMENTS, TRAINER_NAMES, VOICE_NAMES, YOUNGSTER_JOEY } from '../data/trainers';
import { ask, clerk, narrate, nurse } from '../reply';
import type { Rng } from '../rng';
import { freshSide } from '../rules/battle';
import { trainerParty, travelEvent, wildEncounter } from '../rules/encounter';
import { nameOf, type Pokemon } from '../rules/pokemon';
import type { GameState, Line, SceneHandler, StepResult } from '../types';
import { openBag, useItem } from './bag';
import { sayThenPrompt } from './meta';
import { exitNames } from './prompt';

const lead = (party: Pokemon[]): Pokemon => {
  const [first] = party;
  if (!first) throw new Error('A battle needs a Pokémon on both sides');
  return first;
};

function meetTrainer(state: GameState, rng: Rng): StepResult {
  const here = LOCATIONS[state.location];
  const name = rng.pick((here.kind === 'route' && here.trainerNames) || TRAINER_NAMES);
  const isJoey = name === 'Joey';
  const voice = isJoey ? YOUNGSTER_JOEY.voice : rng.pick(VOICE_NAMES);
  const challenge = isJoey ? YOUNGSTER_JOEY.accostment : rng.pick(TRAINER_ACCOSTMENTS);
  const party = trainerParty(state.location, state.party, rng, isJoey ? 'RATTATA' : undefined);
  const first = lead(party);
  return sayThenPrompt(
    {
      ...state,
      scene: {
        kind: 'battle',
        menu: 'main',
        battle: { kind: 'trainer', opponentName: name, voice, foe: { party, ...freshSide() }, mine: freshSide() },
      },
    },
    { say: challenge, voice: { trainer: voice } },
    narrate(`${name} sent out a level ${first.level} ${nameOf(first)}!`),
  );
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

export const travel: SceneHandler<'travel'> = (state, scene, input, rng) => {
  const here = LOCATIONS[state.location];
  const whereNext = narrate(`Where would you like to go next? There is ${exitNames(state)}.`);
  const hasBuilding = (building: 'POKEMART' | 'POKECENTER') =>
    here.kind === 'city' && here.buildings.includes(building);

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
      return sayThenPrompt({ ...state, location }, narrate(`You made it safely to ${LOCATIONS[location].name}.`));
    }
    case 'heal':
    case 'visitCenter':
      if (!hasBuilding('POKECENTER')) {
        return sayThenPrompt(state, narrate(`There is no PokieCenter in ${here.name}.`));
      }
      return ask({ ...state, scene: { kind: 'center' } }, [nurse(WELCOME_CENTER)]);
    case 'visitMart':
      if (!hasBuilding('POKEMART')) return sayThenPrompt(state, narrate(`There is no PokieMart in ${here.name}.`));
      return ask({ ...state, scene: { kind: 'mart' } }, [clerk(WELCOME_MART)]);
    case 'openBag':
      return openBag(state);
    case 'useItem':
      return useItem(state, scene, input, rng);
    default:
      return null;
  }
};

/** Steps back outside and does what was asked there. Stays inside if the trip can't be made. */
export const goOutside: SceneHandler<'center' | 'mart'> = (state, _scene, input, rng) => {
  const refusal = input.type === 'goTo' ? refuseTrip(state, input.location) : null;
  if (refusal) return sayThenPrompt(state, refusal);
  return travel({ ...state, scene: { kind: 'travel' } }, { kind: 'travel' }, input, rng);
};
