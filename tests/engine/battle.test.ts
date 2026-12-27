import { expect, test } from 'vitest';
import type { MoveId } from '../../src/engine/data/moves';
import { scriptedRng, seededRng } from '../../src/engine/rng';
import { type Battle, freshSide } from '../../src/engine/rules/battle';
import { maxHp, type Pokemon } from '../../src/engine/rules/pokemon';
import { step } from '../../src/engine/step';
import type { GameInput, GameState } from '../../src/engine/types';
import { adventure, deepFreeze, plain, play, text } from './helpers';

const strong = () => plain('BULBASAUR', 40, { moves: [{ id: 'TACKLE', pp: 35 }] });
const weak = () => plain('RATTATA', 4, { hp: 1 });
const growler = () => plain('PIDGEY', 5, { moves: [{ id: 'GROWL', pp: 40 }] });

function fighting(kind: Battle['kind'], foes: Pokemon[], overrides: Partial<GameState> = {}): GameState {
  const opponentName = { wild: 'wild', trainer: 'Jill', rival: 'Blue' }[kind];
  return adventure({
    party: [strong()],
    scene: {
      kind: 'battle',
      menu: 'main',
      battle: { kind, opponentName, foe: { party: foes, ...freshSide() }, mine: freshSide() },
    },
    ...overrides,
  });
}

const foeOf = (state: GameState) => (state.scene.kind === 'battle' ? state.scene.battle.foe.party[0] : undefined);
const tackle: GameInput = { type: 'move', move: 'TACKLE' };

test('fight lists the moves and a move plays a turn', () => {
  const asked = play(fighting('wild', [growler()]), [{ type: 'fight' }]);
  expect(text(asked.reply)).toBe('Your bulbasaur knows tackle. Say one of these moves!');
  const { reply } = play(asked.state, [tackle]);
  expect(text(reply)).toContain("Red's bulbasaur used tackle!");
  expect(text(reply)).toMatch(/did \d+ H P of damage to wild pidgey/);
});

test.each([[{ type: 'move' }], [{ type: 'move', move: 'SOLAR_BEAM' }]] satisfies [GameInput][])(
  'a move the Pokémon does not know costs no turn: %j',
  (input) => {
    const start = deepFreeze(fighting('wild', [growler()]));
    const { state, reply } = play(start, [input]);
    expect(state.party).toEqual(start.party);
    expect(foeOf(state)).toEqual(foeOf(start));
    expect(text(reply)).toContain('That is not an available move.');
  },
);

test('a move without pp costs no turn, unless every move is out', () => {
  const some = [
    plain('BULBASAUR', 40, {
      moves: [
        { id: 'TACKLE', pp: 0 },
        { id: 'GROWL', pp: 1 },
      ],
    }),
  ];
  expect(text(play(fighting('wild', [growler()], { party: some }), [tackle]).reply)).toContain('out of PP');
  const none = [plain('BULBASAUR', 40, { moves: [{ id: 'TACKLE', pp: 0 }] })];
  expect(text(play(fighting('wild', [growler()], { party: none }), [tackle]).reply)).toContain('used struggle!');
});

test('winning a wild battle gives experience and returns to the route', () => {
  const start = fighting('wild', [weak()]);
  const { state, reply } = play(start, [tackle]);
  expect(state.scene).toEqual({ kind: 'travel', training: true });
  expect(state.party[0]?.experience).toBeGreaterThan(start.party[0]?.experience ?? 0);
  expect(state.money).toBe(0);
  expect(text(reply)).toMatch(/Red defeated wild rattata! bulbasaur gained \d+ experience\./);
});

test('level ups and new moves are announced', () => {
  const party = [plain('BULBASAUR', 6, { experience: 342 })];
  const { state, reply } = play(fighting('wild', [weak()], { party }), [tackle]);
  expect(state.party[0]?.level).toBe(7);
  expect(text(reply)).toContain('bulbasaur went up to level 7!');
  expect(text(reply)).toContain('bulbasaur learned leech seed!');
});

test('a trainer sends out the next Pokémon', () => {
  const { state, reply } = play(fighting('trainer', [weak(), growler()]), [tackle]);
  expect(foeOf(state)?.species).toBe('PIDGEY');
  expect(text(reply)).toContain('Jill sent out level 5 pidgey!');
});

test('beating a trainer pays between 30 and 55 per foe level', () => {
  for (let seed = 0; seed < 50; seed++) {
    // Tackle can miss, so keep trying.
    const rng = seededRng(seed);
    let state = fighting('trainer', [weak(), plain('EEVEE', 6, { hp: 0 })]);
    while (state.scene.kind === 'battle') state = step(state, tackle, rng).state;
    expect(state.scene).toEqual({ kind: 'travel', training: true });
    expect(state.money).toBeGreaterThanOrEqual(300);
    expect(state.money).toBeLessThanOrEqual(550);
  }
});

test('beating the rival heals the party and gives Pokéballs and potions', () => {
  const party = [{ ...strong(), hp: 5 }];
  const { state, reply } = play(fighting('rival', [weak()], { party, location: 'PALLET_TOWN' }), [tackle]);
  expect(state.bag).toEqual({ POKEBALL: 5, POTION: 5 });
  expect(state.party[0]?.hp).toBe(maxHp(state.party[0] as Pokemon));
  expect(state.scene).toEqual({ kind: 'travel' });
  expect(text(reply)).toContain('Smell ya later!');
});

test('running works only from wild battles', () => {
  expect(play(fighting('wild', [growler()]), [{ type: 'run' }]).state.scene).toEqual({
    kind: 'travel',
    training: true,
  });
  for (const kind of ['trainer', 'rival'] as const) {
    const start = fighting(kind, [growler()]);
    const { state, reply } = play(start, [{ type: 'run' }]);
    expect(state).toEqual(start);
    expect(text(reply)).toContain("Can't run away");
  }
});

test('switching names real Pokémon', () => {
  const start = fighting('wild', [growler()], { party: [strong(), plain('EEVEE', 6), plain('PIKACHU', 7, { hp: 0 })] });
  const asked = play(start, [{ type: 'switch' }]);
  expect(text(asked.reply)).toContain('You have the following Pokemon left: eevee.');
  const { state, reply } = play(asked.state, [{ type: 'pokemon', species: 'EEVEE' }]);
  expect(state.party.map((p) => p.species)).toEqual(['EEVEE', 'BULBASAUR', 'PIKACHU']);
  expect(text(reply)).toContain('Red took out bulbasaur, and put in eevee.');
  expect(text(reply)).toContain('wild pidgey used growl!');
});

test('switching clears stat changes', () => {
  const start = fighting('wild', [growler()], { party: [strong(), plain('EEVEE', 6)] });
  if (start.scene.kind !== 'battle') throw new Error('unreachable');
  start.scene.battle.mine.stages.atk = -4;
  const { state } = play(start, [{ type: 'switch', species: 'EEVEE' }]);
  // Only the foe's growl after the switch still counts.
  expect(state.scene).toMatchObject({ battle: { mine: { stages: { atk: -1 } } } });
});

test.each(['BULBASAUR', 'PIKACHU', 'CHARIZARD', undefined] as const)(
  'switching to %s is refused without a foe turn',
  (species) => {
    const party = [strong(), plain('EEVEE', 6), plain('PIKACHU', 7, { hp: 0 })];
    const start = fighting('wild', [growler()], { party });
    const { state, reply } = play(start, [{ type: 'switch', species }]);
    expect(state.party).toEqual(party);
    expect(foeOf(state)).toEqual(foeOf(start));
    expect(text(reply)).not.toContain('used');
  },
);

test('with nobody to switch to, the battle menu stays', () => {
  const start = fighting('wild', [growler()]);
  const { state, reply } = play(start, [{ type: 'switch' }]);
  expect(state).toEqual(start);
  expect(text(reply)).toContain("You don't have any other healthy Pokemon!");
});

test('fainting with others left forces a switch without a free foe turn', () => {
  const party = [plain('RATTATA', 3, { hp: 1, status: { kind: 'POISON' } }), plain('EEVEE', 6)];
  const fainted = play(fighting('wild', [growler()], { party }), [tackle]);
  expect(fainted.state.scene).toMatchObject({ kind: 'battle', menu: 'mustSwitch' });
  expect(text(fainted.reply)).toContain('Your rattata has fainted!');

  for (const type of ['fight', 'run', 'openBag', 'goBack'] as const) {
    expect(play(fainted.state, [{ type }]).state).toEqual(fainted.state);
  }
  const next = play(fainted.state, [{ type: 'switch', species: 'EEVEE' }]);
  expect(next.state.scene).toMatchObject({ kind: 'battle', menu: 'main' });
  expect(next.state.party[0]).toEqual(plain('EEVEE', 6));
  expect(text(next.reply)).not.toContain('used');
});

test('go back returns to the battle menu', () => {
  const { state } = play(fighting('wild', [growler()]), [{ type: 'fight' }, { type: 'goBack' }]);
  expect(state.scene).toMatchObject({ kind: 'battle', menu: 'main' });
});

test('battle inputs are never changed in place', () => {
  const start = deepFreeze(fighting('trainer', [weak(), growler()]));
  expect(() => step(start, tackle, seededRng(1))).not.toThrow();
});

test.each([
  [{ status: { kind: 'PARALYZE' } }, {}, 0, "Red's bulbasaur is paralyzed! It can't move!"],
  [{ status: { kind: 'FREEZE' } }, {}, 0.5, "Red's bulbasaur is frozen solid!"],
  [{ status: { kind: 'FREEZE' } }, {}, 0, "Red's bulbasaur thawed out!"],
  [{}, { confused: 3 }, 0.9, "Red's bulbasaur is confused!"],
  [{}, { confused: 3 }, 0.4, 'It hurt itself in its confusion, and lost'],
  [{}, { confused: 1 }, 0.4, "Red's bulbasaur snapped out of its confusion!"],
  [{ status: { kind: 'BURN' } }, {}, 0.5, "Red's bulbasaur lost 10 H P to its burn."],
] satisfies [Partial<Pokemon>, object, number, string][])('a turn with %j %j says so', (mine, side, roll, said) => {
  const foe = plain('SLOWBRO', 60, { moves: [{ id: 'GROWL', pp: 40 }] });
  const start = fighting('wild', [foe], { party: [{ ...strong(), ...mine }] });
  if (start.scene.kind !== 'battle') throw new Error('unreachable');
  Object.assign(start.scene.battle.mine, side);
  expect(text(step(start, tackle, scriptedRng(Array(60).fill(roll))).reply)).toContain(said);
});

test('hits, flinches and confusion are described', () => {
  const using = (id: MoveId) => {
    const start = fighting('wild', [plain('SLOWBRO', 40)], { party: [plain('MEW', 40, { moves: [{ id, pp: 5 }] })] });
    return text(step(start, { type: 'move', move: id }, scriptedRng(Array(60).fill(0))).reply);
  };
  expect(using('FURY_ATTACK')).toContain('It hit 2 times!');
  expect(using('BITE')).toContain('wild slowbro flinched!');
  expect(using('CONFUSE_RAY')).toContain('wild slowbro became confused!');
});

test('switching clears confusion', () => {
  const start = fighting('wild', [growler()], { party: [strong(), plain('EEVEE', 6)] });
  if (start.scene.kind !== 'battle') throw new Error('unreachable');
  start.scene.battle.mine.confused = 4;
  const { state } = play(start, [{ type: 'switch', species: 'EEVEE' }]);
  expect(state.scene.kind === 'battle' && state.scene.battle.mine.confused).toBeFalsy();
});

const bomb: GameInput = { type: 'move', move: 'SELF_DESTRUCT' };
const bomber = (hp = 30) => plain('GEODUDE', 40, { hp, moves: [{ id: 'SELF_DESTRUCT', pp: 5 }] });

test('a wild Pokémon that teleports away ends the battle', () => {
  const abra = plain('ABRA', 60);
  const { state, reply } = play(fighting('wild', [abra], { party: [plain('GEODUDE', 5)] }), [tackle]);
  expect(state.scene).toEqual({ kind: 'travel', training: true });
  expect(text(reply)).toContain('wild abra used teleport! wild abra got away!');
  expect(text(reply)).not.toContain('experience');
});

test('when both sides faint, nobody gains and another Pokémon must step in', () => {
  const start = fighting('trainer', [weak(), growler()], { party: [bomber(), plain('EEVEE', 6)] });
  const { state, reply } = play(start, [bomb]);
  expect(state.party.map((p) => p.experience)).toEqual(start.party.map((p) => p.experience));
  expect(state.scene).toMatchObject({ kind: 'battle', menu: 'mustSwitch' });
  expect(foeOf(state)?.species).toBe('PIDGEY');
  expect(text(reply)).toContain('Your geodude has fainted!');
  expect(text(reply)).toContain('Jill sent out level 5 pidgey!');
  const next = play(state, [{ type: 'pokemon', species: 'EEVEE' }]).state;
  expect(next.scene).toMatchObject({ kind: 'battle', menu: 'main' });
});

test('taking the last opponent down along with it still wins, and a healthy Pokémon leads', () => {
  for (const kind of ['wild', 'trainer'] as const) {
    const { state } = play(fighting(kind, [weak()], { party: [bomber(), plain('EEVEE', 6)] }), [bomb]);
    expect(state.scene).toEqual({ kind: 'travel', training: true });
    expect(state.party.map((p) => p.species)).toEqual(['EEVEE', 'GEODUDE']);
  }
});

test('with nobody left, taking the opponent down along with it is a loss', () => {
  const { state } = play(fighting('trainer', [weak()], { party: [bomber()], money: 300 }), [bomb]);
  expect(state).toMatchObject({ scene: { kind: 'blackout' }, money: 200 });
});

test('a Pokémon that was sent out and is still standing gets half of the experience', () => {
  const party = [plain('ABRA', 15), strong(), plain('EEVEE', 20)];
  const switched = play(fighting('wild', [growler()], { party }), [{ type: 'switch', species: 'BULBASAUR' }]).state;
  const { state, reply } = play(switched, [tackle]);
  const gained = state.party.map((p, i) => p.experience - (switched.party[i]?.experience ?? 0));
  expect(state.party.map((p) => p.species)).toEqual(['BULBASAUR', 'ABRA', 'EEVEE']);
  expect(gained[0]).toBeGreaterThan(1);
  expect(gained).toEqual([gained[0], Math.floor((gained[0] ?? 0) / 2), 0]);
  expect(text(reply)).toContain(`abra gained ${gained[1]} experience for helping.`);
});

test('taking part counts for one opponent, and not after fainting', () => {
  const party = [plain('ABRA', 15), strong()];
  const swap: GameInput = { type: 'switch', species: 'BULBASAUR' };
  const switched = play(fighting('trainer', [weak(), plain('EEVEE', 5, { hp: 1 })], { party }), [swap]).state;
  const first = play(switched, [tackle]).state;
  const second = play(first, [tackle]).state;
  expect(first.party[1]?.experience).toBeGreaterThan(15 ** 3);
  expect(second.party[1]?.experience).toBe(first.party[1]?.experience);

  const fainting = [plain('RATTATA', 5, { hp: 1, moves: [{ id: 'GROWL', pp: 5 }] }), strong()];
  const foe = plain('PIDGEY', 9, { moves: [{ id: 'QUICK_ATTACK', pp: 30 }] });
  let state = fighting('wild', [foe], { party: fainting });
  while (state.party[0]?.hp) state = play(state, [{ type: 'move', move: 'GROWL' }]).state;
  state = play(state, [swap]).state;
  while (state.scene.kind === 'battle') state = play(state, [tackle]).state;
  expect(state.party[1]).toMatchObject({ species: 'RATTATA', hp: 0, experience: 5 ** 3 });
});

test('teleporting away yourself does not sound like losing the Pokémon', () => {
  const party = [plain('ABRA', 60)];
  const { state, reply } = play(fighting('wild', [growler()], { party }), [{ type: 'move', move: 'TELEPORT' }]);
  expect(state.scene).toEqual({ kind: 'travel', training: true });
  expect(state.party).toHaveLength(1);
  expect(text(reply)).toContain('used teleport! You got away safely!');
});
