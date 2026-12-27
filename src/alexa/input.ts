import type { IntentRequest, Request, Slot } from 'ask-sdk-model';
import { FOSSIL_IDS, ITEM_IDS } from '../engine/data/items';
import { DIRECTIONS, LOCATION_IDS } from '../engine/data/locations';
import { MOVE_IDS } from '../engine/data/moves';
import { SPECIES_IDS } from '../engine/data/species';
import type { GameInput } from '../engine/types';

const GENDERS = ['boy', 'girl'] as const;

type SimpleInput = Exclude<
  GameInput['type'],
  | 'gender'
  | 'name'
  | 'pokemon'
  | 'switch'
  | 'withdraw'
  | 'deposit'
  | 'move'
  | 'useItem'
  | 'goTo'
  | 'fossil'
  | 'buy'
  | 'quantity'
>;

const SIMPLE_INTENTS: Record<string, SimpleInput> = {
  'AMAZON.YesIntent': 'yes',
  'AMAZON.NoIntent': 'no',
  'AMAZON.HelpIntent': 'help',
  'AMAZON.StopIntent': 'stop',
  'AMAZON.CancelIntent': 'stop',
  'AMAZON.NavigateHomeIntent': 'stop',
  'AMAZON.StartOverIntent': 'startOver',
  SkipIntent: 'skip',
  FightIntent: 'fight',
  BagIntent: 'openBag',
  RunIntent: 'run',
  GoBackIntent: 'goBack',
  TrainIntent: 'train',
  LeaveIntent: 'leave',
  PokeCenterIntent: 'visitCenter',
  PokeMartIntent: 'visitMart',
  HealIntent: 'heal',
  MoneyIntent: 'askMoney',
  AskItemsIntent: 'askStock',
  CheckPokemonIntent: 'checkPokemon',
  BicycleIntent: 'bicycle',
  GymIntent: 'gym',
  WhereAmIIntent: 'whereAmI',
  BoxIntent: 'openBox',
  'AMAZON.NextIntent': 'next',
};

/** The id of the slot value Alexa matched, if it is one the engine knows. */
function matched<T extends string>(slot: Slot | undefined, ids: readonly T[]): T | undefined {
  const match = slot?.resolutions?.resolutionsPerAuthority?.find(({ status }) => status.code === 'ER_SUCCESS_MATCH');
  const id = match?.values[0]?.value.id;
  return ids.find((known) => known === id);
}

/** Leaves the key out when there is nothing to say. */
const optional = <K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } =>
  value === undefined ? {} : ({ [key]: value } as { [P in K]?: V });

function spokenNumber(slot: Slot | undefined): number | undefined {
  // Alexa sends "?" when it heard something that isn't a number.
  const value = slot?.value ? Number(slot.value) : Number.NaN;
  return Number.isNaN(value) ? undefined : value;
}

const capitalize = (name: string | undefined) => name?.replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());

function fromIntent({ intent: { name, slots = {} } }: IntentRequest): GameInput {
  const simple = SIMPLE_INTENTS[name];
  if (simple) return { type: simple };
  const item = optional('item', matched(slots.Item, ITEM_IDS));
  const species = matched(slots.Pokemon, SPECIES_IDS);

  switch (name) {
    case 'SexIntent':
      return { type: 'gender', ...optional('value', matched(slots.Gender, GENDERS)) };
    case 'NameIntent':
      return { type: 'name', ...optional('value', capitalize(slots.Name?.value)) };
    case 'ChoosePokemonIntent':
      return { type: 'pokemon', ...optional('species', species) };
    case 'SwitchPokemonIntent':
      return { type: 'switch', ...optional('species', species) };
    case 'WithdrawIntent':
      return { type: 'withdraw', ...optional('species', species) };
    case 'DepositIntent':
      return { type: 'deposit', ...optional('species', species) };
    case 'ChooseMoveIntent':
      return { type: 'move', ...optional('move', matched(slots.Move, MOVE_IDS)) };
    case 'UseItemIntent':
      return { type: 'useItem', ...item, ...optional('species', species ?? (slots.Pokemon?.value ? null : undefined)) };
    case 'ChooseLocationIntent':
    case 'DirectionIntent':
      return {
        type: 'goTo',
        ...optional('location', matched(slots.Location, LOCATION_IDS)),
        ...optional('direction', matched(slots.Direction, DIRECTIONS)),
      };
    case 'FossilIntent':
      return { type: 'fossil', ...optional('fossil', matched(slots.Fossil, FOSSIL_IDS)) };
    case 'PurchaseIntent':
      return { type: 'buy', ...item, ...optional('quantity', spokenNumber(slots.Quantity)) };
    case 'ChooseNumberIntent':
      return { type: 'quantity', ...optional('value', spokenNumber(slots.Quantity)) };
    default:
      return { type: 'unknown' };
  }
}

export function toInput(request: Request): GameInput {
  if (request.type === 'LaunchRequest') return { type: 'launch' };
  return request.type === 'IntentRequest' ? fromIntent(request) : { type: 'unknown' };
}
