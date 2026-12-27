import { ITEMS, type Item, type ItemId } from '../data/items';
import { SPECIES, type SpeciesId } from '../data/species';
import { ask, list, narrate, PAUSE, player } from '../reply';
import type { Rng } from '../rng';
import { attemptCatch, type Shakes } from '../rules/capture';
import { maxHp, nameOf, type Pokemon, recallAttacks } from '../rules/pokemon';
import type { GameInput, GameState, Line, Scene, SceneHandler, StepResult } from '../types';
import { MAX_BOX, MAX_PARTY } from './box';
import { carryOn, evolveAt, nextQuestion } from './growth';
import { sayThenPrompt } from './meta';
import { bagContents, prompt } from './prompt';
import { takeTurn } from './turn';

const NOT_A_POKEMON = 'That is not a valid pokemon. Please repeat your choice.';

const ESCAPES: Record<Exclude<Shakes, 4>, string> = {
  0: 'Oh, no! The Pokemon broke free!',
  1: 'Aww! It appeared to be caught!',
  2: 'Aargh! Almost had it!',
  3: 'Shoot! It was so close too!',
};

export function openBag(state: GameState): StepResult {
  if (!bagContents(state)) return sayThenPrompt(state, narrate('Your bag is empty! Choose another action.'));
  const next: GameState = { ...state, scene: { kind: 'bag', from: state.scene } };
  return ask(next, prompt(next));
}

const spend = (state: GameState, item: ItemId): GameState => ({
  ...state,
  bag: { ...state.bag, [item]: (state.bag[item] ?? 0) - 1 },
});

function throwBall(state: GameState, from: Scene, item: ItemId, rng: Rng): StepResult {
  if (from.kind !== 'battle') {
    return sayThenPrompt(state, narrate("Can't use a Pokieball here! Select a different item or go back."));
  }
  const { battle } = from;
  const [target] = battle.foe.party;
  if (battle.kind !== 'wild' || !target) {
    return sayThenPrompt(
      state,
      narrate("You can't use a Pokéball on a trainer's Pokemon! Choose another item or go back!"),
    );
  }

  if (state.party.length >= MAX_PARTY && state.box.length >= MAX_BOX) {
    return sayThenPrompt(
      state,
      narrate('Your party and your box are full, so there is no room for another Pokemon! Choose something else.'),
    );
  }

  const next = spend(state, item);
  const { caught, shakes } = attemptCatch(target, item, rng);
  const lines: Line[] = [narrate(`${state.player.name} used ${ITEMS[item].name}!`)];
  for (let i = 0; i < Math.min(shakes, 3); i++) lines.push({ sound: 'ballShake' });

  if (!caught) {
    lines.push(player(state, ESCAPES[shakes as Exclude<Shakes, 4>]));
    return takeTurn(next, battle, null, lines, rng);
  }
  lines.push(PAUSE, { sound: 'caught' }, player(state, `Gotcha! ${nameOf(target)} was caught!`));
  const mine = recallAttacks(target);
  if (next.party.length < MAX_PARTY) return carryOn({ ...next, party: [...next.party, mine] }, lines);
  lines.push(narrate(`Your party is full, so ${nameOf(target)} was sent to your box.`));
  return carryOn({ ...next, box: [...next.box, mine] }, lines);
}

function useStone(state: GameState, from: Scene, id: ItemId, species: SpeciesId | null | undefined): StepResult {
  const { name } = ITEMS[id];
  if (from.kind === 'battle') {
    return sayThenPrompt(state, narrate(`You can't use a ${name} in battle! Choose another item or go back.`));
  }
  if (species === null) return sayThenPrompt(state, narrate(NOT_A_POKEMON));
  const able = new Set(state.party.map((p) => p.species).filter((kind) => SPECIES[kind].moonStone));
  if (species === undefined && able.size > 1) {
    const names = [...able].map((kind) => SPECIES[kind].name);
    return ask(state, [narrate(`Which Pokemon, ${list(names, 'or')}? Say use the ${name} on, and then its name.`)]);
  }
  const index = state.party.findIndex(
    (pokemon) => SPECIES[pokemon.species].moonStone && (species === undefined || pokemon.species === species),
  );
  const stone = state.party[index] && SPECIES[state.party[index].species].moonStone;
  if (!stone) {
    const said = species ? `It won't have any effect on ${SPECIES[species].name}.` : `Nobody here can use a ${name}.`;
    return sayThenPrompt(state, narrate(said));
  }
  const evolved = evolveAt({ ...spend(state, id), scene: from }, index, stone);
  const question = nextQuestion(evolved.state);
  return sayThenPrompt(question ? { ...evolved.state, scene: question } : evolved.state, ...evolved.lines);
}

const helps = (item: Extract<Item, { kind: 'medicine' }>, pokemon: Pokemon) =>
  pokemon.hp > 0 && ((item.hp > 0 && pokemon.hp < maxHp(pokemon)) || (item.curesStatus && pokemon.status !== null));

/** Uses an item from the bag or straight from another scene. `from` is where play goes on afterwards. */
export function useItem(
  state: GameState,
  from: Scene,
  input: Extract<GameInput, { type: 'useItem' }>,
  rng: Rng,
): StepResult {
  const { item: id, species } = input;
  if (!id) return sayThenPrompt(state, narrate('That is not a valid item. Please repeat your choice.'));
  if ((state.bag[id] ?? 0) < 1) {
    return sayThenPrompt(state, narrate(`You do not have any ${ITEMS[id].name}s left! Say another item.`));
  }
  const item = ITEMS[id];
  if (item.kind === 'ball') return throwBall(state, from, id, rng);
  if (item.kind === 'stone') return useStone(state, from, id, species);

  const candidates = species === undefined ? state.party.slice(0, 1) : state.party.filter((p) => p.species === species);
  const [first] = candidates;
  if (!first) return sayThenPrompt(state, narrate(NOT_A_POKEMON));
  const target = candidates.find((pokemon) => helps(item, pokemon));
  if (!target) return sayThenPrompt(state, narrate(`It won't have any effect on ${nameOf(first)}.`));

  const treated: Pokemon = {
    ...target,
    hp: Math.min(maxHp(target), target.hp + item.hp),
    status: item.curesStatus ? null : target.status,
  };
  const next = { ...spend(state, id), party: state.party.map((p) => (p === target ? treated : p)), scene: from };
  const said = narrate(
    `${state.player.name} used ${item.name}! ${nameOf(treated)} now has ${treated.hp} out of ${maxHp(treated)} H P.`,
  );
  return from.kind === 'battle' ? takeTurn(next, from.battle, null, [said], rng) : sayThenPrompt(next, said);
}

export const bag: SceneHandler<'bag'> = (state, scene, input, rng) => {
  switch (input.type) {
    case 'useItem':
      return useItem(state, scene.from, input, rng);
    case 'buy':
      // "A potion" on its own sounds like shopping, but here it answers "what would you like to use?"
      return useItem(state, scene.from, { ...input, type: 'useItem' }, rng);
    case 'openBag':
      return ask(state, prompt(state));
    case 'goBack':
    case 'leave':
    case 'no': {
      const back: GameState = { ...state, scene: scene.from };
      return ask(back, prompt(back));
    }
    default:
      return null;
  }
};
