import { expect, test } from 'vitest';
import { render } from '../../src/alexa/render';
import { ITEM_IDS } from '../../src/engine/data/items';
import { DIRECTIONS, LOCATION_IDS } from '../../src/engine/data/locations';
import { MOVE_IDS } from '../../src/engine/data/moves';
import { SPECIES_IDS, type SpeciesId } from '../../src/engine/data/species';
import { STARTERS } from '../../src/engine/data/starters';
import { type Rng, seededRng } from '../../src/engine/rng';
import { maxHp } from '../../src/engine/rules/pokemon';
import { newGame, step } from '../../src/engine/step';
import type { GameInput, GameState } from '../../src/engine/types';
import { adventure, plain, text } from './helpers';

const SIMPLE = [
  ...[
    'yes',
    'yes',
    'yes',
    'no',
    'fight',
    'whereAmI',
    'openBag',
    'run',
    'goBack',
    'train',
    'train',
    'train',
    'train',
    'train',
    'train',
    'leave',
    'launch',
  ],
  ...[
    'visitCenter',
    'visitMart',
    'heal',
    'askMoney',
    'askStock',
    'checkPokemon',
    'bicycle',
    'gym',
    'openBox',
    'next',
    'help',
    'unknown',
    'startOver',
  ],
] as Extract<GameInput, { type: 'yes' }>['type'][];

function randomInput(state: GameState, rng: Rng): GameInput {
  const known = state.party[0]?.moves.map((m) => m.id) ?? [];
  const familiar = [...STARTERS, ...[...state.party, ...state.box].map((p) => p.species)];
  const species = () => (rng.next() < 0.1 ? rng.pick(SPECIES_IDS) : rng.pick(familiar));
  const maybe = <T>(items: readonly T[]) => (rng.next() < 0.1 ? undefined : rng.pick(items));
  switch (rng.int(0, 11)) {
    case 0:
      return {
        type: 'goTo',
        ...(rng.next() < 0.5 ? { location: maybe(LOCATION_IDS) } : { direction: maybe(DIRECTIONS) }),
      };
    case 1:
      return { type: 'buy', item: maybe(ITEM_IDS), quantity: maybe([-1, 0, 1, 2, 3]) };
    case 2:
      return { type: 'quantity', value: maybe([0, 1, 5, 1.5]) };
    case 3:
      return { type: 'useItem', item: maybe(ITEM_IDS), species: maybe([null, species()]) };
    case 4:
      return { type: rng.pick(['switch', 'pokemon', 'withdraw', 'deposit'] as const), species: maybe([species()]) };
    case 5:
      return { type: 'gender', value: maybe(['boy', 'girl'] as const) };
    case 6:
      return { type: 'name', value: maybe(['Ash', 'Gary']) };
    case 7:
    case 8:
    case 9:
      return { type: 'move', move: maybe(known.length > 0 ? known : MOVE_IDS) };
    default:
      return { type: rng.pick(SIMPLE) };
  }
}

/** A Pokémon close to its next level, and hard to beat. */
function grown(species: SpeciesId, level: number) {
  const pokemon = plain(species, level, { experience: (level + 1) ** 3 - 1 });
  return { ...pokemon, evs: { ...pokemon.evs, atk: 252, spatk: 252 } };
}

function checkNumbers(value: unknown, path = 'state') {
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${path} is ${value}`);
  if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) checkNumbers(inner, `${path}.${key}`);
  }
}

test('random play never breaks', () => {
  const reached = new Set<string>();
  let caught = 0;
  for (let seed = 0; seed < 200; seed++) {
    const rng = seededRng(seed);
    // Half of the games start from the beginning, and half where Pokémon grow and the gym is near.
    let state =
      seed % 2
        ? adventure({
            location: rng.pick(['VIRIDIAN_CITY', 'VIRIDIAN_FOREST', 'PEWTER_CITY'] as const),
            rivalStarter: 'CHARMANDER',
            party: [grown('BULBASAUR', 14), grown('CATERPIE', 6), grown('PIDGEY', 17)],
          })
        : step(newGame(rng), { type: seed % 4 ? 'skip' : 'launch' }, rng).state;
    // Rich and well stocked, so that random play sees the Mart and the bag.
    state = { ...state, money: 5000, bag: { POKEBALL: 20, MASTER_BALL: 3, POTION: 10 } };
    for (let turn = 0; turn < 300; turn++) {
      const input = randomInput(state, rng);
      const result = step(state, input, rng);
      state = result.state;
      reached.add(state.scene.kind);
      caught = Math.max(caught, state.party.length + state.box.length);

      const context = `seed ${seed}, turn ${turn}, ${JSON.stringify(input)}`;
      checkNumbers(state);
      const foes = state.scene.kind === 'battle' ? state.scene.battle.foe.party : [];
      for (const p of [...state.party, ...state.box, ...foes]) {
        expect(p.hp, context).toBeGreaterThanOrEqual(0);
        expect(p.hp, context).toBeLessThanOrEqual(maxHp(p));
        expect(p.moves.length, context).toBeLessThanOrEqual(4);
      }
      expect(state.money, context).toBeGreaterThanOrEqual(0);
      for (const amount of Object.values(state.bag)) expect(amount, context).toBeGreaterThanOrEqual(0);
      expect(state.party.length, context).toBeLessThanOrEqual(6);
      if (state.scene.kind === 'travel') expect(state.party[0]?.hp, context).toBeGreaterThan(0);
      for (const won of [state.badges, state.beaten]) expect(new Set(won).size, context).toBe(won.length);
      const ssml = render(result.reply.lines, 'https://example.com/audio');
      expect(ssml.length, context).toBeLessThanOrEqual(8000);
      expect(ssml.match(/<audio/g)?.length ?? 0, context).toBeLessThanOrEqual(5);
      const heard = `${text(result.reply)} | ${text(result.reply.reprompt)}`;
      expect(text(result.reply), context).not.toBe('');
      expect(heard, context).not.toMatch(/undefined|NaN|\[object|null/);
    }
  }
  expect([...reached].sort()).toEqual(
    [
      ...['askGender', 'askName', 'askRivalGender', 'askRivalName', 'bag', 'battle', 'blackout', 'box', 'center'],
      ...[
        'chooseStarter',
        'confirmReset',
        'evolve',
        'learnMove',
        'mart',
        'resume',
        'rivalChallenge',
        'story',
        'travel',
      ],
    ].sort(),
  );
  expect(caught).toBeGreaterThan(2);
}, 60_000);
