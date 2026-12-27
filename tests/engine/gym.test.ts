import { expect, test } from 'vitest';
import { STARTERS } from '../../src/engine/data/starters';
import { seededRng } from '../../src/engine/rng';
import type { Pokemon } from '../../src/engine/rules/pokemon';
import { specialParty } from '../../src/engine/scenes/challenge';
import type { GameInput, GameState } from '../../src/engine/types';
import { adventure, plain, play, text, untilOver } from './helpers';

const summary = (party: Pokemon[]) => party.map(({ species, level }) => `${species} ${level}`);
const partyOf = (id: Parameters<typeof specialParty>[0], state: GameState) =>
  summary(specialParty(id, state, seededRng(1)));
const withParty = (...levels: number[]) => adventure({ party: levels.map((level) => plain('BULBASAUR', level)) });

const champion = (): Pokemon =>
  plain('SQUIRTLE', 60, {
    moves: [
      { id: 'HYDRO_PUMP', pp: 20 },
      { id: 'ICE_BEAM', pp: 20 },
    ],
  });
const gym: GameInput = { type: 'gym' };
const inPewter = (overrides: Partial<GameState> = {}) =>
  adventure({ location: 'PEWTER_CITY', lastCity: 'PEWTER_CITY', party: [champion()], ...overrides });
const opponent = ({ scene }: GameState) => (scene.kind === 'battle' ? scene.battle.opponentName : null);

test('the gym has its original levels, or follows a stronger party', () => {
  expect(partyOf('LIAM', withParty(10))).toEqual(['GEODUDE 10', 'SANDSHREW 11']);
  expect(partyOf('BROCK', withParty(10))).toEqual(['GEODUDE 12', 'ONIX 14']);
  expect(partyOf('LIAM', withParty(5, 30, 8))).toEqual(['GEODUDE 26', 'SANDSHREW 27']);
  expect(partyOf('BROCK', withParty(5, 30, 8))).toEqual(['GEODUDE 28', 'ONIX 30']);
});

test("Brock's Pokémon know his moves", () => {
  const moves = specialParty('BROCK', withParty(10), seededRng(1)).map((p) => p.moves);
  expect(moves.map((known) => known.map(({ id }) => id))).toEqual([
    ['TACKLE', 'DEFENSE_CURL'],
    ['TACKLE', 'SCREECH', 'ROCK_TOMB'],
  ]);
  expect(moves[1]?.[2]).toEqual({ id: 'ROCK_TOMB', pp: 10 });
});

test('the gym goes from Liam to Brock to the badge', () => {
  const liam = play(inPewter({ money: 0 }), [gym]);
  expect(opponent(liam.state)).toBe('Camper Liam');
  expect(text(liam.reply)).toContain('Camper Liam sent out a level 56 geodude!');
  expect(text(play(liam.state, [{ type: 'run' }]).reply)).toContain("Can't run away");

  const first = untilOver(liam.state, 'HYDRO_PUMP');
  expect(first.state).toMatchObject({ beaten: ['LIAM'], badges: [], scene: { kind: 'travel' } });
  expect(text(first.reply)).toContain('Brock is next! Say go to the gym when you are ready.');

  const brock = play({ ...first.state, money: 0 }, [gym]);
  expect(opponent(brock.state)).toBe('Brock');
  const second = untilOver(brock.state, 'HYDRO_PUMP');
  expect(second.state).toMatchObject({
    beaten: ['LIAM', 'BROCK'],
    badges: ['BOULDER'],
    money: 1400,
    scene: { kind: 'travel' },
  });
  expect(text(second.reply)).toContain('Red received the Boulder Badge!');
  expect(text(second.reply)).toContain(
    "The road past Pewter City isn't open yet, but you can keep training and catching Pokemon.",
  );

  const after = play(second.state, [gym]);
  expect(after.state).toEqual(second.state);
  expect(text(after.reply)).toContain('Brock has nothing left to teach you');
});

test('Pewter City offers the gym until Brock is beaten', () => {
  const offer = (state: GameState) => text(play(state, [{ type: 'help' }]).reply);
  expect(offer(inPewter())).toContain('go to the gym');
  expect(offer(inPewter({ beaten: ['LIAM', 'BROCK'], badges: ['BOULDER'] }))).not.toContain('gym');
  expect(offer(inPewter({ location: 'VIRIDIAN_CITY' }))).not.toContain('gym');
});

test('losing to Brock is an ordinary blackout, and Liam stays beaten', () => {
  const start = inPewter({ beaten: ['LIAM'], party: [plain('PIDGEY', 5, { hp: 1 })], money: 300 });
  let { state } = play(start, [gym]);
  state = untilOver(state, 'TACKLE').state;
  expect(state).toMatchObject({ scene: { kind: 'blackout', free: false }, money: 200, badges: [], beaten: ['LIAM'] });
  const back = play(state, [{ type: 'yes' }]).state;
  expect(back.location).toBe('PEWTER_CITY');
  expect(opponent(play(back, [gym]).state)).toBe('Brock');
});

test('there is no gym anywhere else', () => {
  for (const kind of ['travel', 'center', 'mart'] as const) {
    const start = adventure({ location: 'VIRIDIAN_CITY', scene: { kind } });
    const { state, reply } = play(start, [gym]);
    expect(state).toEqual(start);
    expect(text(reply)).toContain('There is no gym here.');
  }
});

test('the gym can be reached from inside another building', () => {
  for (const kind of ['center', 'mart'] as const) {
    expect(opponent(play(inPewter({ scene: { kind } }), [gym]).state)).toBe('Camper Liam');
  }
});

// ---- The rival on Route 22

const toRoute22: GameInput = { type: 'goTo', location: 'ROUTE_22' };
const inViridian = (overrides: Partial<GameState> = {}) =>
  adventure({ location: 'VIRIDIAN_CITY', party: [champion()], rivalStarter: 'BULBASAUR', ...overrides });

test('the rival waits on Route 22 until he is beaten', () => {
  const met = play(inViridian(), [toRoute22]);
  expect(met.state).toMatchObject({ location: 'ROUTE_22', scene: { kind: 'rivalChallenge' } });
  expect(text(met.reply)).toContain('Blue');

  const refused = play(met.state, [{ type: 'no' }]);
  expect(refused.state).toMatchObject({ location: 'ROUTE_22', scene: { kind: 'travel' }, beaten: [] });
  const again = play(refused.state, [{ type: 'goTo', location: 'VIRIDIAN_CITY' }, toRoute22]);
  expect(again.state.scene).toEqual({ kind: 'rivalChallenge' });

  const fight = play(again.state, [{ type: 'yes' }]);
  expect(opponent(fight.state)).toBe('Blue');
  const won = untilOver(fight.state, 'ICE_BEAM');
  expect(won.state).toMatchObject({ beaten: ['RIVAL_22'], scene: { kind: 'travel' }, location: 'ROUTE_22' });
  expect(won.state.money).toBeGreaterThan(0);
  const quiet = play(won.state, [{ type: 'goTo', location: 'VIRIDIAN_CITY' }, toRoute22]);
  expect(quiet.state.scene).toEqual({ kind: 'travel' });
});

test('the player can walk away from the rival', () => {
  const met = play(inViridian(), [toRoute22]).state;
  const { state } = play(met, [{ type: 'goTo', location: 'VIRIDIAN_CITY' }]);
  expect(state).toMatchObject({ location: 'VIRIDIAN_CITY', scene: { kind: 'travel' } });
});

test('the bag can be used before answering the rival', () => {
  const hurt = { ...champion(), hp: 10 };
  const met = play(inViridian({ party: [hurt], bag: { POTION: 1 } }), [toRoute22]).state;
  const { state } = play(met, [{ type: 'openBag' }, { type: 'useItem', item: 'POTION' }]);
  expect(state).toMatchObject({ scene: { kind: 'rivalChallenge' }, bag: { POTION: 0 } });
});

test('losing to the rival costs money, unlike the first time', () => {
  const start = inViridian({ party: [plain('PIDGEY', 9, { hp: 1 })], money: 300 });
  let { state } = play(start, [toRoute22, { type: 'yes' }]);
  state = untilOver(state, 'TACKLE').state;
  expect(state).toMatchObject({ scene: { kind: 'blackout', free: false }, money: 200, beaten: [] });
});

test.each([
  ['BULBASAUR', ['PIDGEY 9', 'CHARMANDER 9'], ['PIDGEOTTO 20', 'CHARMELEON 20']],
  ['CHARMANDER', ['PIDGEY 9', 'SQUIRTLE 9'], ['PIDGEOTTO 20', 'WARTORTLE 20']],
  ['SQUIRTLE', ['PIDGEY 9', 'BULBASAUR 9'], ['PIDGEOTTO 20', 'IVYSAUR 20']],
  ['PIKACHU', ['PIDGEY 9', 'EEVEE 9'], ['PIDGEOTTO 20', 'EEVEE 20']],
] as const)('after choosing %s, the rival has %j', (starter, early, late) => {
  expect(STARTERS).toContain(starter);
  const choosing = adventure({ party: [], scene: { kind: 'chooseStarter', choice: starter } });
  const { state } = play(choosing, [{ type: 'yes' }]);
  expect(partyOf('RIVAL_22', state)).toEqual(early);
  expect(partyOf('RIVAL_22', { ...state, party: [plain('PIDGEY', 20)] })).toEqual(late);
});

test('a rival whose starter is not known brings only his Pidgey', () => {
  expect(partyOf('RIVAL_22', adventure({ rivalStarter: null }))).toEqual(['PIDGEY 9']);
});

test('coming back to a gym battle says who it is against', () => {
  const { state } = play(inPewter(), [gym, { type: 'launch' }]);
  expect(text(play(state, [{ type: 'yes' }]).reply)).toContain(
    "Your squirtle is battling Camper Liam's level 56 geodude.",
  );
});

test('gym heard as the name Jim still goes to the gym', () => {
  expect(opponent(play(inPewter(), [{ type: 'name', value: 'Jim' }]).state)).toBe('Camper Liam');
  const naming = adventure({ party: [], scene: { kind: 'askRivalName' } });
  expect(play(naming, [{ type: 'name', value: 'Jim' }]).state.rival.name).toBe('Jim');
});
