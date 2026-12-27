import type { MoveId } from '../../src/engine/data/moves';
import { SPECIES, type SpeciesId } from '../../src/engine/data/species';
import { type Rng, seededRng } from '../../src/engine/rng';
import { type Battle, freshSide } from '../../src/engine/rules/battle';
import type { Pokemon } from '../../src/engine/rules/pokemon';
import { createPokemon } from '../../src/engine/rules/pokemon';
import { newGame, step } from '../../src/engine/step';
import type { GameInput, GameState, Line, Reply, Scene } from '../../src/engine/types';

const ZEROS = { hp: 0, atk: 0, def: 0, spatk: 0, spdef: 0, speed: 0 };

/** A Pokémon with no individual variation, so its stats are predictable. */
export function plain(species: SpeciesId, level: number, overrides: Partial<Pokemon> = {}): Pokemon {
  const pokemon = { ...createPokemon(species, level, seededRng(1)), ivs: ZEROS, evs: ZEROS };
  return { ...pokemon, hp: Math.floor((2 * baseHp(species) * level) / 100) + level + 10, ...overrides };
}

const baseHp = (species: SpeciesId) => SPECIES[species].base.hp;

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

/** What a player hears, without voices, sounds or pauses. */
export function text(reply: Reply | Line[]): string {
  const lines = Array.isArray(reply) ? reply : reply.lines;
  return lines
    .flatMap((line) => ('say' in line ? [line.say] : []))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Plays inputs in order and returns the last result. */
export function play(state: GameState, inputs: GameInput[], rng: Rng = seededRng(1)) {
  let result: { state: GameState; reply: Reply } | undefined;
  for (const input of inputs) result = step(result?.state ?? state, input, rng);
  if (!result) throw new Error('No inputs given');
  return result;
}

/** Uses one move until the battle ends. */
export function untilOver(state: GameState, move: MoveId) {
  let current = play(state, [{ type: 'move', move }]);
  for (let turn = 0; current.state.scene.kind === 'battle'; turn++) {
    if (turn === 50) throw new Error('The battle never ended');
    current = play(current.state, [{ type: 'move', move }], seededRng(turn));
  }
  return current;
}

/** A game that has reached the open world with one Pokémon. */
export function adventure(overrides: Partial<GameState> = {}): GameState {
  return {
    ...newGame(seededRng(1)),
    player: { name: 'Red', gender: 'boy' },
    rival: { name: 'Blue', gender: 'boy' },
    party: [plain('BULBASAUR', 5)],
    location: 'ROUTE_1',
    scene: { kind: 'travel' },
    ...overrides,
  };
}

/** One example of every scene. */
export function everyScene(): GameState[] {
  const battle: Battle = {
    kind: 'wild',
    opponentName: 'wild',
    foe: { party: [plain('PIDGEY', 4)], ...freshSide() },
    mine: freshSide(),
  };
  const next: Scene = { kind: 'travel' };
  const scenes: Scene[] = [
    { kind: 'story', beat: 0 },
    { kind: 'story', beat: 1 },
    { kind: 'chooseStarter' },
    { kind: 'chooseStarter', choice: 'SQUIRTLE' },
    { kind: 'travel' },
    { kind: 'center' },
    { kind: 'challenge', id: 'RIVAL_22' },
    { kind: 'fossil' },
    { kind: 'box', page: 0 },
    { kind: 'battle', battle, menu: 'main' },
    { kind: 'battle', battle, menu: 'moves' },
    { kind: 'battle', battle, menu: 'switch' },
    { kind: 'battle', battle, menu: 'mustSwitch' },
    { kind: 'mart' },
    { kind: 'mart', item: 'POTION' },
    { kind: 'mart', item: 'POTION', quantity: 2 },
    { kind: 'bag', from: next },
    { kind: 'blackout', free: false },
    { kind: 'resume', next },
    { kind: 'confirmReset', next },
  ];
  const party = [plain('BULBASAUR', 5), plain('EEVEE', 6)];
  const learning = plain('BULBASAUR', 20, { pending: { moves: ['SWEET_SCENT'] } });
  const unnamed = (kind: 'askGender' | 'askName' | 'askRivalName' | 'askRivalGender') => ({
    ...newGame(seededRng(1)),
    scene: { kind },
  });
  return [
    ...(['askGender', 'askName', 'askRivalName', 'askRivalGender'] as const).map(unnamed),
    ...scenes.map((scene) => adventure({ scene, party, bag: { POTION: 2 } })),
    adventure({ party: [learning], scene: { kind: 'learnMove', index: 0, move: 'SWEET_SCENT' } }),
    adventure({
      party: [plain('CATERPIE', 7, { pending: { moves: [], evolve: true } })],
      scene: { kind: 'evolve', index: 0 },
    }),
    adventure({ location: 'PALLET_TOWN' }),
    adventure({ location: 'VIRIDIAN_CITY' }),
  ];
}
