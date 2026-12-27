import { expect, test } from 'vitest';
import type { LocationId } from '../../src/engine/data/locations';
import { seededRng } from '../../src/engine/rng';
import type { Pokemon } from '../../src/engine/rules/pokemon';
import { specialParty } from '../../src/engine/scenes/challenge';
import type { GameInput, GameState, SpecialTrainerId } from '../../src/engine/types';
import { adventure, plain, play, text, untilOver } from './helpers';

/** Wins every battle, though opponents rise to its level. */
const champion = (overrides: Partial<Pokemon> = {}): Pokemon =>
  plain('MEWTWO', 70, { hp: 5000, moves: [{ id: 'PSYCHIC', pp: 40 }], ...overrides });
const at = (location: LocationId, overrides: Partial<GameState> = {}) =>
  adventure({ location, lastCity: location, party: [champion()], badges: ['BOULDER'], ...overrides });
const go = (direction: 'NORTH' | 'SOUTH' | 'EAST' | 'WEST' | 'UP' | 'DOWN'): GameInput => ({ type: 'goTo', direction });
const yes: GameInput = { type: 'yes' };
const waiting = ({ scene }: GameState) => (scene.kind === 'challenge' ? scene.id : null);
const opponent = ({ scene }: GameState) => (scene.kind === 'battle' ? scene.battle.opponentName : null);
const partyOf = (id: SpecialTrainerId, level: number, overrides: Partial<GameState> = {}) =>
  specialParty(id, adventure({ party: [plain('PIDGEY', level)], ...overrides }), seededRng(1)).map(
    (p) => `${p.species} ${p.level}`,
  );

const BRIDGE = ['CALE', 'ALI', 'TIMMY', 'RELI', 'ETHAN', 'BRIDGE_ROCKET'] as const;

test('the road east of Pewter City opens with the Boulder Badge', () => {
  const early = play(at('PEWTER_CITY', { badges: [] }), [{ type: 'help' }]);
  expect(text(early.reply)).not.toContain('route 3');
  for (const kind of ['travel', 'center'] as const) {
    const start = at('PEWTER_CITY', { badges: [], scene: { kind } });
    const tried = play(start, [go('EAST')]);
    expect(tried.state).toEqual(start);
    expect(text(tried.reply)).toContain('Brock');
  }
  const open = play(at('PEWTER_CITY'), [{ type: 'help' }]);
  expect(text(open.reply)).toContain('go east to route 3');
  expect(play(open.state, [go('EAST')]).state.location).toBe('ROUTE_3');
});

test('Mt. Moon has a Pokémon Center, and a cave to walk down into', () => {
  const { state, reply } = play(at('ROUTE_3'), [go('NORTH')]);
  expect(text(reply)).toContain('You made it safely to mount moon.');
  expect(text(reply)).toContain('go to the PokieCenter, go south to route 3, or go down to the lower cave');
  expect(play(state, [{ type: 'visitCenter' }]).state.scene).toEqual({ kind: 'center' });
  const below = play(state, [go('DOWN')]).state;
  expect(below.location).toBe('LOWER_CAVE');
  expect(play(below, [go('UP')]).state.location).toBe('MT_MOON');
});

test('named trainers have their original teams, and keep up with a stronger party', () => {
  expect(partyOf('MOON_ROCKET', 5)).toEqual(['RATTATA 13', 'ZUBAT 13']);
  expect(partyOf('MIGUEL', 5)).toEqual(['GRIMER 12', 'VOLTORB 12', 'KOFFING 12']);
  expect(partyOf('CALE', 5)).toEqual(['CATERPIE 10', 'WEEDLE 10', 'METAPOD 10', 'KAKUNA 10']);
  expect(partyOf('BRIDGE_ROCKET', 5)).toEqual(['EKANS 15', 'ZUBAT 15']);
  expect(partyOf('BRIDGE_ROCKET', 40)).toEqual(['ARBOK 32', 'GOLBAT 32']);
  expect(partyOf('RIVAL_CERULEAN', 5, { rivalStarter: 'SQUIRTLE' })).toEqual([
    ...['PIDGEOTTO 17', 'ABRA 16', 'RATTATA 15', 'SQUIRTLE 18'],
  ]);
  expect(partyOf('RIVAL_CERULEAN', 30, { rivalStarter: null })).toEqual(['PIDGEOTTO 24', 'KADABRA 23', 'RATICATE 22']);
  expect(partyOf('DIANA', 5)).toEqual(['GOLDEEN 19']);
  expect(partyOf('LUIS', 5)).toEqual(['HORSEA 16', 'SHELLDER 16']);
  expect(partyOf('MISTY', 5)).toEqual(['STARYU 18', 'STARMIE 21']);
  expect(partyOf('MISTY', 30)).toEqual(['STARYU 27', 'STARMIE 30']);
});

test('outside gyms, teams rise to four fifths of the party, and never drop below their original levels', () => {
  expect(partyOf('CALE', 12)).toEqual(partyOf('CALE', 1));
  expect(partyOf('ETHAN', 22)).toEqual(['MANKEY 18']);
  expect(partyOf('ETHAN', 25)).toEqual(['MANKEY 20']);
  expect(partyOf('ETHAN', 50)).toEqual(['PRIMEAPE 40']);
});

test('the lower cave leads past a grunt and Miguel to a fossil and Route 4', () => {
  const met = play(at('LOWER_CAVE', { money: 0 }), [go('EAST')]);
  expect(waiting(met.state)).toBe('MOON_ROCKET');
  expect(met.state.location).toBe('LOWER_CAVE');
  expect(text(met.reply)).toContain('Will you battle the Team Rocket grunt? Say yes, or say no to step back.');

  const first = untilOver(play(met.state, [yes]).state, 'PSYCHIC');
  expect(first.state).toMatchObject({ beaten: ['MOON_ROCKET'], bag: { MOON_STONE: 1 }, location: 'LOWER_CAVE' });
  expect(waiting(first.state)).toBe('MIGUEL');

  const second = untilOver(play(first.state, [yes]).state, 'PSYCHIC');
  expect(second.state.scene).toEqual({ kind: 'fossil' });
  expect(text(second.reply)).toContain(
    'Which one will you take, the dome fossil or the helix fossil? Or say no to leave them.',
  );
  expect(play(second.state, [yes]).state).toEqual(second.state);

  const { state, reply } = play(second.state, [{ type: 'fossil', fossil: 'HELIX' }]);
  expect(state).toMatchObject({ fossil: 'HELIX', location: 'ROUTE_4', scene: { kind: 'travel' } });
  expect(state).not.toHaveProperty('heading');
  expect(text(reply)).toMatch(/helix fossil!.*You made it safely to route 4\./);
  // Nobody is in the way any more, in either direction.
  expect(play(state, [go('WEST'), go('EAST')]).state.location).toBe('ROUTE_4');
});

test('questions about growing come before the next one in the way', () => {
  const ready = champion({
    level: 15,
    species: 'CHARMANDER',
    experience: 16 ** 3 - 1,
    moves: [...(['SWIFT', 'GROWL', 'SCRATCH', 'LEER'] as const).map((id) => ({ id, pp: 40 }))],
    evs: { hp: 252, atk: 252, def: 252, spatk: 252, spdef: 252, speed: 252 },
  });
  const helpers = [champion(), champion()];
  const start = at('LOWER_CAVE', { party: [{ ...ready, hp: 40 }, ...helpers] });
  const battle = play(start, [go('EAST'), yes]).state;
  if (battle.scene.kind !== 'battle') throw new Error('No battle');
  battle.scene.battle.foe.party = [plain('RATTATA', 13, { hp: 1 })];
  const won = untilOver(battle, 'SWIFT').state;
  expect(won.scene).toEqual({ kind: 'evolve', index: 0 });
  // Leaving and coming back in between changes nothing.
  const back = play(won, [{ type: 'stop' }, { type: 'launch' }, yes]).state;
  expect(waiting(play(back, [yes]).state)).toBe('MIGUEL');
});

test('no, another place, or losing never leads forward', () => {
  const met = play(at('LOWER_CAVE', { beaten: ['MOON_ROCKET'] }), [go('EAST')]).state;
  for (const input of [{ type: 'no' }, { type: 'goBack' }, { type: 'run' }] satisfies GameInput[]) {
    const { state } = play(met, [input]);
    expect(state).toMatchObject({ location: 'LOWER_CAVE', scene: { kind: 'travel' }, beaten: ['MOON_ROCKET'] });
    expect(state).not.toHaveProperty('heading');
    expect(waiting(play(state, [go('EAST')]).state)).toBe('MIGUEL');
  }
  const away = play(met, [go('UP')]).state;
  expect(away).toMatchObject({ location: 'MT_MOON', scene: { kind: 'travel' } });
  expect(away).not.toHaveProperty('heading');

  const weak = at('CERULEAN_CITY', { party: [plain('PIDGEY', 5, { hp: 1 })], beaten: ['RIVAL_CERULEAN', 'CALE'] });
  let { state } = play(weak, [go('NORTH'), yes]);
  expect(opponent(state)).toBe('Lass Ali');
  state = untilOver(state, 'TACKLE').state;
  expect(state.scene.kind).toBe('blackout');
  const back = play(state, [yes]).state;
  expect(back).toMatchObject({ location: 'CERULEAN_CITY', scene: { kind: 'travel' }, beaten: weak.beaten });
  expect(back).not.toHaveProperty('heading');
});

test('the rival, five trainers and a recruiter stand between Cerulean City and Route 24', () => {
  let { state } = play(at('CERULEAN_CITY', { rivalStarter: 'SQUIRTLE' }), [go('NORTH')]);
  for (const id of ['RIVAL_CERULEAN', ...BRIDGE] as const) {
    expect(waiting(state)).toBe(id);
    expect(state.location).toBe('CERULEAN_CITY');
    const money = state.money;
    state = { ...state, party: [champion()] };
    state = untilOver(play(state, [yes]).state, 'PSYCHIC').state;
    expect(state.beaten).toContain(id);
    if (id === 'BRIDGE_ROCKET') expect(state.money - money).toBe(5000);
  }
  expect(state).toMatchObject({ location: 'ROUTE_24', scene: { kind: 'travel' } });
  expect(play(state, [go('EAST')]).state.location).toBe('ROUTE_25');
});

test("Misty's gym leads to the Cascade Badge", () => {
  const gym: GameInput = { type: 'gym' };
  let state = at('CERULEAN_CITY');
  expect(text(play(state, [{ type: 'help' }]).reply)).toContain('go to the gym');
  for (const name of ['Swimmer Luis', 'Picnicker Diana', 'Misty']) {
    state = play({ ...state, party: [champion()], money: 0 }, [gym]).state;
    expect(opponent(state)).toBe(name);
    const won = untilOver(state, 'PSYCHIC');
    state = won.state;
    if (name === 'Misty') expect(text(won.reply)).toContain('Red received the Cascade Badge!');
  }
  expect(state).toMatchObject({ badges: ['BOULDER', 'CASCADE'], money: 2100, beaten: ['LUIS', 'DIANA', 'MISTY'] });
  expect(text(play(state, [gym]).reply)).toContain('Misty has nothing left to teach you');
  expect(text(play(state, [{ type: 'help' }]).reply)).not.toContain('gym');
});

test("Misty's Pokémon know her moves", () => {
  const moves = specialParty('MISTY', adventure(), seededRng(1)).map((p) => p.moves.map(({ id }) => id));
  expect(moves).toEqual([
    ['TACKLE', 'HARDEN', 'RECOVER', 'WATER_PULSE'],
    ['SWIFT', 'RECOVER', 'RAPID_SPIN', 'WATER_PULSE'],
  ]);
});

test('Team Rocket walks the lower cave', () => {
  const names = Array.from({ length: 300 }, (_, seed) => play(at('LOWER_CAVE'), [{ type: 'train' }], seededRng(seed)))
    .map(({ state }) => opponent(state))
    .filter((name) => name && name !== 'wild');
  expect(new Set(names)).toEqual(new Set(['the Team Rocket grunt']));
});

test('a moon stone can be used while someone is waiting for an answer', () => {
  const party = [champion(), plain('CLEFAIRY', 12)];
  const met = play(at('LOWER_CAVE', { party, bag: { MOON_STONE: 1 } }), [go('EAST')]).state;
  const { state } = play(met, [{ type: 'openBag' }, { type: 'useItem', item: 'MOON_STONE' }]);
  expect(state.party[1]?.species).toBe('CLEFABLE');
  expect(waiting(state)).toBe('MOON_ROCKET');
});

test('moving on from Mt. Moon still tells of the Pokémon Center', () => {
  const { reply } = play(at('MT_MOON', { scene: { kind: 'travel', training: true } }), [{ type: 'leave' }]);
  expect(text(reply)).toContain('You can go to the PokieCenter, go south to route 3, or go down');
});
