import { WELCOME_CENTER, WELCOME_MART } from '../data/dialogue';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import { TRAINER_ACCOSTMENTS, TRAINER_NAMES, VOICE_NAMES, YOUNGSTER_JOEY } from '../data/trainers';
import { ask, clerk, narrate, nurse } from '../reply';
import type { Rng } from '../rng';
import { freshSide } from '../rules/battle';
import { trainerParty, travelEvent, wildEncounter } from '../rules/encounter';
import { nameOf, type Pokemon } from '../rules/pokemon';
import type { GameState, SceneHandler, StepResult } from '../types';
import { sayThenPrompt } from './meta';
import { bagContents, exitNames, prompt } from './prompt';

const lead = (party: Pokemon[]): Pokemon => {
  const [first] = party;
  if (!first) throw new Error('A battle needs a Pokémon on both sides');
  return first;
};

function meetTrainer(state: GameState, rng: Rng): StepResult {
  const name = rng.pick(TRAINER_NAMES);
  const isJoey = name === 'Joey';
  const voice = isJoey ? YOUNGSTER_JOEY.voice : rng.pick(VOICE_NAMES);
  const challenge = isJoey ? YOUNGSTER_JOEY.accostment : rng.pick(TRAINER_ACCOSTMENTS);
  const party = trainerParty(state.party, rng);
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

export function openBag(state: GameState): StepResult {
  if (!bagContents(state)) return sayThenPrompt(state, narrate('Your bag is empty! Choose another action.'));
  const next: GameState = { ...state, scene: { kind: 'bag', from: state.scene } };
  return ask(next, prompt(next));
}

export const travel: SceneHandler<'travel'> = (state, _scene, input, rng) => {
  const here = LOCATIONS[state.location];
  const whereNext = narrate(`Where would you like to go next? There is ${exitNames(state)}.`);
  const hasBuilding = (building: 'POKEMART' | 'POKECENTER') =>
    here.kind === 'city' && here.buildings.includes(building);

  switch (input.type) {
    case 'yes':
      if (here.kind === 'city') return ask(state, [whereNext]);
      return (
        explore(state, rng) ?? ask(state, [narrate(`You did not encounter any Pokemon in ${here.name}.`), whereNext])
      );
    case 'no':
      return sayThenPrompt(state, narrate('Ok, take your time.'));
    case 'leave':
      return ask(state, [whereNext]);
    case 'train':
      if (here.kind === 'city') return sayThenPrompt(state, narrate("You can't train here!"));
      return (
        explore(state, rng) ??
        ask(state, [narrate(`You didn't find any pokemon! Say train to keep training, or go to ${exitNames(state)}.`)])
      );
    case 'goTo': {
      const { location } = input;
      if (!location) return sayThenPrompt(state, narrate("I don't know that place."));
      if (!here.exits.includes(location)) {
        return sayThenPrompt(state, narrate(`You can't go to ${LOCATIONS[location].name} from ${here.name}.`));
      }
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
    default:
      return null;
  }
};

/** Steps back outside, then does what was asked there. */
export const goOutside: SceneHandler<'center' | 'mart'> = (state, _scene, input, rng) =>
  travel({ ...state, scene: { kind: 'travel' } }, { kind: 'travel' }, input, rng);
