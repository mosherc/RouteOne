import { SPECIES, type SpeciesId } from '../data/species';
import { ask, narrate } from '../reply';
import { nameOf, type Pokemon } from '../rules/pokemon';
import type { GameInput, GameState, SceneHandler, StepResult } from '../types';
import { sayThenPrompt } from './meta';
import { boxPages, prompt } from './prompt';
import { goOutside } from './travel';
import { sendOut } from './turn';

export const MAX_PARTY = 6;
export const MAX_BOX = 100;

const WHAT_NEXT = narrate(
  "You can say withdraw or deposit, and then a Pokemon's name. Say box to hear what is stored, or say go back.",
);

/** Answers without reading the whole list again. */
const answer = (state: GameState, said: string): StepResult => ask(state, [narrate(said), WHAT_NEXT], [WHAT_NEXT]);

const storing = (state: GameState, page: number): GameState => ({
  ...state,
  scene: { kind: 'box', page: Math.min(page, boxPages(state) - 1) },
});

function askWhich(state: GameState, page: number, asked: 'withdraw' | 'deposit'): StepResult {
  const question = narrate(`Which Pokemon would you like to ${asked}?`);
  return ask({ ...state, scene: { kind: 'box', page, asked } }, [question]);
}

/** Where the highest level Pokémon of a species is, or -1. */
function strongest(pokemon: readonly Pokemon[], species: SpeciesId, mayGo = (_index: number) => true): number {
  let best = -1;
  for (const [index, { species: id, level }] of pokemon.entries()) {
    if (id === species && mayGo(index) && level > (pokemon[best]?.level ?? 0)) best = index;
  }
  return best;
}

const without = (pokemon: readonly Pokemon[], index: number) => pokemon.filter((_, i) => i !== index);

function withdraw(state: GameState, page: number, species: SpeciesId | undefined): StepResult {
  if (!species) return askWhich(state, page, 'withdraw');
  const index = strongest(state.box, species);
  const chosen = state.box[index];
  if (!chosen) return answer(state, `There is no ${SPECIES[species].name} in your box.`);
  if (state.party.length >= MAX_PARTY) return answer(state, 'Your party is full. Deposit a Pokemon first.');
  const next = { ...state, party: [...state.party, chosen], box: without(state.box, index) };
  return answer(storing(next, page), `Your level ${chosen.level} ${nameOf(chosen)} joined your party.`);
}

function deposit(state: GameState, page: number, species: SpeciesId | undefined): StepResult {
  if (!species) return askWhich(state, page, 'deposit');
  if (!state.party.some((pokemon) => pokemon.species === species)) {
    return answer(state, `There is no ${SPECIES[species].name} in your party.`);
  }
  if (state.box.length >= MAX_BOX) return answer(state, 'Your box is full. Withdraw a Pokemon first.');
  const index = strongest(state.party, species, (leaving) => without(state.party, leaving).some(({ hp }) => hp > 0));
  const chosen = state.party[index];
  if (!chosen) return answer(state, 'Your party needs a Pokemon that can battle.');

  const rest = without(state.party, index);
  const party = sendOut(
    rest,
    rest.findIndex(({ hp }) => hp > 0),
  );
  const next = { ...state, party: index === 0 ? party : rest, box: [...state.box, chosen] };
  return answer(storing(next, page), `Your level ${chosen.level} ${nameOf(chosen)} was sent to your box.`);
}

export const box: SceneHandler<'box'> = (state, scene, input, rng) => {
  const show = (page: number) => {
    const next = storing(state, page);
    return ask(next, prompt(next), [WHAT_NEXT]);
  };
  switch (input.type) {
    case 'openBox':
      return show(0);
    case 'next':
      return show((scene.page + 1) % boxPages(state));
    case 'withdraw':
      return withdraw(storing(state, scene.page), scene.page, input.species);
    case 'deposit':
      return deposit(storing(state, scene.page), scene.page, input.species);
    case 'pokemon':
      return scene.asked ? box(state, scene, { ...input, type: scene.asked }, rng) : null;
    case 'goBack':
    case 'leave':
    case 'no':
    case 'heal':
    case 'visitCenter':
      return sayThenPrompt({ ...state, scene: { kind: 'center' } });
    case 'goTo':
    case 'gym':
    case 'visitMart':
      return goOutside(state, scene, input, rng);
    default:
      return null;
  }
};

/** What to say when the box is asked for where there isn't one. Null for any other input. */
export function noBoxHere(state: GameState, { type }: GameInput): StepResult | null {
  return type === 'openBox' || type === 'withdraw' || type === 'deposit'
    ? sayThenPrompt(state, narrate('You can only use your box in a Pokemon Center.'))
    : null;
}
