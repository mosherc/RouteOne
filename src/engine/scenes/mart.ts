import { ITEM_IDS, ITEMS, type ItemId } from '../data/items';
import { LOCATIONS } from '../data/locations';
import { ask, clerk, list, narrate } from '../reply';
import type { GameState, SceneHandler, StepResult } from '../types';
import { openBag } from './bag';
import { sayThenPrompt } from './meta';
import { prompt } from './prompt';
import { goOutside } from './travel';

const MAX_QUANTITY = 99;
const NOT_CHOSEN = clerk(
  "You have not chosen an item yet! Please ask me how much money you have, what items I have, or just tell me what you'd like to buy. Or you can leave! NO SOUP FOR YOU!",
);

const isSold = (item: ItemId) => ITEMS[item].price !== undefined;
const priceOf = (item: ItemId) => ITEMS[item].price ?? 0;

const NOT_SOLD = clerk("I don't sell that.");

const stock = clerk(
  `I have the following items: ${list(
    ITEM_IDS.filter(isSold).map((id) => `${ITEMS[id].name}s`),
    'and',
  )}. What would you like to buy?`,
);

function moneyRemark(money: number): string {
  if (money < 1000) {
    return "Looks like you're running a little low! Don't think about shoplifting me, my Growlithe is watching you!";
  }
  if (money < 10000) {
    return "Have I got a deal just for you! I'll let you have this swell Magikarp for just 500. What do you say? ... Well I don't give refunds!";
  }
  if (money < 50000) {
    return "That's enough for a few Rage Candy Bars! Just 300 PokieDollars! Totally nothing suspicious about that!";
  }
  if (money < 100000) return "Jeez kid, did your mom give you all that allowance? What's in your wallet?";
  return "Oh my Arceus! I don't think I've ever seen that much money!";
}

const QUANTITY_LIMIT = clerk(`I can only sell you from 1 to ${MAX_QUANTITY} at a time.`);

function askHowMany(state: GameState, item: ItemId): StepResult {
  const next: GameState = { ...state, scene: { kind: 'mart', item } };
  return ask(next, prompt(next));
}

function order(state: GameState, item: ItemId, quantity: number | undefined): StepResult {
  const valid = quantity !== undefined && Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY;
  if (!valid) {
    return sayThenPrompt({ ...state, scene: { kind: 'mart', item } }, QUANTITY_LIMIT);
  }
  const cost = priceOf(item) * quantity;
  if (cost > state.money) {
    return ask({ ...state, scene: { kind: 'mart', item } }, [
      clerk(
        `That will cost you ${cost} PokieDollars. You don't have enough money! You trying to steal from me? I'll call my Growlithe on you! Select a different amount or item.`,
      ),
    ]);
  }
  const next: GameState = { ...state, scene: { kind: 'mart', item, quantity } };
  return ask(next, prompt(next));
}

export const mart: SceneHandler<'mart'> = (state, scene, input, rng) => {
  const browsing: GameState = { ...state, scene: { kind: 'mart' } };
  switch (input.type) {
    case 'buy':
      if (input.item && isSold(input.item)) {
        return input.quantity === undefined ? askHowMany(state, input.item) : order(state, input.item, input.quantity);
      }
      return scene.item ? sayThenPrompt(state, NOT_SOLD) : ask(state, [NOT_SOLD, stock]);
    case 'quantity':
      return scene.item ? order(state, scene.item, input.value) : ask(state, [NOT_CHOSEN]);
    case 'yes': {
      const { item, quantity } = scene;
      if (!item) return ask(state, [stock]);
      if (quantity === undefined) return ask(state, prompt(state));
      return ask(
        {
          ...browsing,
          money: state.money - priceOf(item) * quantity,
          bag: { ...state.bag, [item]: (state.bag[item] ?? 0) + quantity },
        },
        [
          clerk(
            'Thank you for your purchase! What would you like to do next? You can purchase a new item, or you can ask to leave.',
          ),
        ],
      );
    }
    case 'no':
      return ask(browsing, [
        clerk(
          "Ok, I have canceled the order. You can ask me how much money you have, what items I have, or just tell me what you'd like to buy. Or you can get the hell outta here!",
        ),
      ]);
    case 'askStock':
      return ask(browsing, [stock]);
    case 'askMoney':
      return ask(
        state,
        [
          clerk(`You have ${state.money} PokieDollars. ${moneyRemark(state.money)}`),
          clerk(
            "Come on, don't be such a slowpoke! What would you like to do next? Ask me what am I selling, tell me what you want to buy, or leave!",
          ),
        ],
        prompt(state),
      );
    case 'leave':
    case 'goBack':
      return sayThenPrompt(
        { ...state, scene: { kind: 'travel' } },
        clerk('Goodbye!'),
        narrate(`You leave the PokieMart and now you're back in ${LOCATIONS[state.location].name}.`),
      );
    case 'openBag':
      return openBag(state);
    case 'goTo':
    case 'gym':
    case 'visitCenter':
      return goOutside(state, scene, input, rng);
    default:
      return null;
  }
};
