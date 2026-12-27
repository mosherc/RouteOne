import { expect, test } from 'vitest';
import { MOVES } from '../../src/engine/data/moves';
import { freshSide } from '../../src/engine/rules/battle';
import { maxHp } from '../../src/engine/rules/pokemon';
import type { GameInput, GameState, Scene } from '../../src/engine/types';
import { adventure, deepFreeze, plain, play, text } from './helpers';

const foe = () => plain('PIDGEY', 5, { moves: [{ id: 'GROWL', pp: 40 }] });
const battle = (kind: 'wild' | 'trainer'): Scene => ({
  kind: 'battle',
  menu: 'main',
  battle: { kind, opponentName: 'Jill', foe: { party: [foe()], ...freshSide() }, mine: freshSide() },
});
const inBag = (from: Scene, overrides: Partial<GameState> = {}) =>
  adventure({
    party: [plain('BULBASAUR', 20, { hp: 5 }), plain('EEVEE', 20)],
    bag: { POTION: 2, MASTER_BALL: 1, FULL_HEAL: 1 },
    scene: { kind: 'bag', from },
    ...overrides,
  });

test('opening the bag lists counts', () => {
  const { reply } = play(adventure({ bag: { POTION: 2, POKEBALL: 1 } }), [{ type: 'openBag' }]);
  expect(text(reply)).toContain('You have the following items: 2 potions and 1 pokéball.');
});

test('a potion heals, uses one, and gives the foe a turn', () => {
  const { state, reply } = play(inBag(battle('wild')), [{ type: 'useItem', item: 'POTION' }]);
  expect(state.party[0]?.hp).toBe(25);
  expect(state.bag.POTION).toBe(1);
  expect(state.scene).toMatchObject({ kind: 'battle', menu: 'main', battle: { mine: { stages: { atk: -1 } } } });
  expect(text(reply)).toContain('used growl!');
});

test('outside battle a potion gives no foe turn', () => {
  const { state, reply } = play(inBag({ kind: 'travel' }), [{ type: 'useItem', item: 'POTION' }]);
  expect(state.party[0]?.hp).toBe(25);
  expect(state.scene).toEqual({ kind: 'travel' });
  expect(text(reply)).not.toContain('growl');
});

test('healing stops at max hp', () => {
  const party = [plain('EEVEE', 5, { hp: 15 })];
  const { state } = play(inBag({ kind: 'travel' }, { party }), [{ type: 'useItem', item: 'POTION' }]);
  expect(state.party).toEqual([plain('EEVEE', 5)]);
});

test('a full heal cures status', () => {
  const party = [plain('EEVEE', 5, { status: { kind: 'POISON' } })];
  const { state } = play(inBag({ kind: 'travel' }, { party }), [{ type: 'useItem', item: 'FULL_HEAL' }]);
  expect(state.party[0]?.status).toBeNull();
});

test.each([
  ['a ball outside battle', { kind: 'travel' }, { type: 'useItem', item: 'MASTER_BALL' }],
  ["a ball on a trainer's Pokémon", battle('trainer'), { type: 'useItem', item: 'MASTER_BALL' }],
  ['a potion at full hp', { kind: 'travel' }, { type: 'useItem', item: 'POTION', species: 'EEVEE' }],
  ['a full heal on the healthy', battle('wild'), { type: 'useItem', item: 'FULL_HEAL' }],
  ['an item with none left', battle('wild'), { type: 'useItem', item: 'ULTRA_BALL' }],
  ['an unrecognised item', battle('wild'), { type: 'useItem' }],
  ['an unrecognised Pokémon', battle('wild'), { type: 'useItem', item: 'POTION', species: null }],
  ['a Pokémon not in the party', battle('wild'), { type: 'useItem', item: 'POTION', species: 'CHARIZARD' }],
] satisfies [string, Scene, GameInput][])('%s consumes nothing', (_, from, input) => {
  const start = deepFreeze(inBag(from));
  const { state, reply } = play(start, [input]);
  expect(state).toEqual(start);
  expect(text(reply)).not.toBe('');
});

test('a fainted Pokémon cannot be healed with a potion', () => {
  const start = inBag({ kind: 'travel' }, { party: [plain('EEVEE', 5), plain('PIDGEY', 5, { hp: 0 })] });
  expect(play(start, [{ type: 'useItem', item: 'POTION', species: 'PIDGEY' }]).state).toEqual(start);
});

test('a caught Pokémon joins the party and the battle ends', () => {
  const { state, reply } = play(inBag(battle('wild')), [{ type: 'useItem', item: 'MASTER_BALL' }]);
  expect(state.party.map((p) => p.species)).toEqual(['BULBASAUR', 'EEVEE', 'PIDGEY']);
  expect(state.bag.MASTER_BALL).toBe(0);
  expect(state.scene).toEqual({ kind: 'travel', training: true });
  expect(reply.lines).toContainEqual({ sound: 'caught' });
  expect(text(reply)).toContain('Gotcha! pidgey was caught!');
});

test('with six in the party a caught Pokémon goes to the box', () => {
  const party = Array.from({ length: 6 }, () => plain('EEVEE', 5));
  const { state } = play(inBag(battle('wild'), { party }), [{ type: 'useItem', item: 'MASTER_BALL' }]);
  expect(state.party).toEqual(party);
  expect(state.box.map((p) => p.species)).toEqual(['PIDGEY']);
});

test('a failed catch uses the ball and gives the foe a turn', () => {
  const scene = battle('wild');
  if (scene.kind !== 'battle') throw new Error('unreachable');
  scene.battle.foe.party = [plain('VENUSAUR', 50, { moves: [{ id: 'GROWL', pp: 40 }] })];
  const { state, reply } = play(inBag(scene, { bag: { POKEBALL: 1 } }), [{ type: 'useItem', item: 'POKEBALL' }]);
  expect(state.bag.POKEBALL).toBe(0);
  expect(state.scene.kind).toBe('battle');
  expect(text(reply)).toMatch(/Oh, no!|Aww!|Aargh!|Shoot!/);
  expect(text(reply)).toContain('used growl!');
});

test('items can be used in battle without opening the bag first', () => {
  const start = inBag({ kind: 'travel' }, { scene: battle('wild') });
  const { state } = play(start, [{ type: 'useItem', item: 'POTION' }]);
  expect(state.bag.POTION).toBe(1);
  expect(state.scene.kind).toBe('battle');
});

test('go back returns to where the bag was opened', () => {
  for (const from of [battle('trainer'), { kind: 'travel' }, { kind: 'mart' }] satisfies Scene[]) {
    expect(play(inBag(from), [{ type: 'goBack' }]).state.scene).toEqual(from);
  }
});

test('max hp is respected by every medicine', () => {
  const { state } = play(inBag({ kind: 'travel' }, { bag: { MAX_POTION: 1 } }), [
    { type: 'useItem', item: 'MAX_POTION' },
  ]);
  const [first] = state.party;
  expect(first?.hp).toBe(first && maxHp(first));
});

test('naming an item is enough while the bag is open', () => {
  const { state } = play(inBag({ kind: 'travel' }), [{ type: 'buy', item: 'POTION' }]);
  expect(state.party[0]?.hp).toBe(25);
  expect(state.bag.POTION).toBe(1);
});

test('naming an item is enough in battle too', () => {
  const start = inBag({ kind: 'travel' }, { scene: battle('wild') });
  const { state } = play(start, [{ type: 'buy', item: 'POTION' }]);
  expect(state.bag.POTION).toBe(1);
  expect(state.party[0]?.hp).toBe(25);
});

test('with the party and the box full, a ball is not wasted', () => {
  const party = Array.from({ length: 6 }, () => plain('EEVEE', 20));
  const box = Array.from({ length: 100 }, () => plain('RATTATA', 3));
  const start = deepFreeze(inBag(battle('wild'), { party, box }));
  const { state, reply } = play(start, [{ type: 'useItem', item: 'MASTER_BALL' }]);
  expect(state).toEqual(start);
  expect(text(reply)).toContain('Your party and your box are full');
  const roomy = play({ ...start, box: box.slice(1) }, [{ type: 'useItem', item: 'MASTER_BALL' }]);
  expect(roomy.state.box).toHaveLength(100);
});

test('a caught Kakuna can attack, in the party or the box', () => {
  const scene = battle('wild');
  if (scene.kind !== 'battle') throw new Error('unreachable');
  scene.battle.foe.party = [plain('KAKUNA', 12)];
  const full = Array.from({ length: 6 }, () => plain('EEVEE', 20));
  for (const party of [full.slice(1), full]) {
    const { state } = play(inBag(scene, { party }), [{ type: 'useItem', item: 'MASTER_BALL' }]);
    const caught = [...state.party, ...state.box].find((p) => p.species === 'KAKUNA');
    expect(caught?.moves.map((move) => move.id)).toEqual(['HARDEN', 'POISON_STING']);
  }
});

const stones = { MOON_STONE: 1 };
const stone = (): GameInput => ({ type: 'useItem', item: 'MOON_STONE' });

test('a moon stone evolves the Pokémon it is used on', () => {
  const party = [plain('PIDGEY', 20), plain('CLEFAIRY', 12, { hp: 5 })];
  const start = inBag({ kind: 'travel' }, { party, bag: stones });
  for (const input of [stone(), { ...stone(), species: 'CLEFAIRY' } as GameInput]) {
    const { state, reply } = play(start, [input]);
    expect(state.party.map((p) => p.species)).toEqual(['PIDGEY', 'CLEFABLE']);
    expect(state.bag.MOON_STONE).toBe(0);
    expect(state.scene).toEqual({ kind: 'travel' });
    expect(text(reply)).toContain('Congratulations! Your clefairy evolved into clefable!');
  }
});

test('a moon stone is not spent where it does nothing', () => {
  const party = [plain('PIDGEY', 20), plain('CLEFAIRY', 12)];
  const { state, reply } = play(inBag({ kind: 'travel' }, { party, bag: stones }), [
    { type: 'useItem', item: 'MOON_STONE', species: 'PIDGEY' },
  ]);
  expect(state.bag).toEqual(stones);
  expect(text(reply)).toContain("It won't have any effect on pidgey.");
  const fighting = play(inBag(battle('wild'), { party, bag: stones }), [stone()]);
  expect(fighting.state.bag).toEqual(stones);
  expect(text(fighting.reply)).toContain("You can't use a moon stone in battle!");
  const nobody = play(inBag({ kind: 'travel' }, { bag: stones }), [stone()]);
  expect(nobody.state.bag).toEqual(stones);
});

test('a moon stone never leaves a Pokémon without an attack', () => {
  for (const species of ['JIGGLYPUFF', 'CLEFAIRY', 'NIDORINA', 'NIDORINO'] as const) {
    const quiet = plain(species, 5, { moves: [{ id: 'SING', pp: 15 }] });
    const { state } = play(inBag({ kind: 'travel' }, { party: [quiet], bag: stones }), [stone()]);
    expect(state.party[0]?.species).not.toBe(species);
    const attacks = state.party[0]?.moves.filter(({ id }) => MOVES[id].category !== 'STATUS');
    expect(attacks?.length, species).toBeGreaterThan(0);
  }
});

test('with several Pokémon a moon stone could evolve, the player says which', () => {
  const party = [plain('JIGGLYPUFF', 12), plain('CLEFAIRY', 12)];
  const start = inBag({ kind: 'travel' }, { party, bag: stones });
  const asked = play(start, [stone()]);
  expect(asked.state).toEqual(start);
  expect(text(asked.reply)).toBe(
    'Which Pokemon, jigglypuff or clefairy? Say use the moon stone on, and then its name.',
  );
  const { state } = play(asked.state, [{ type: 'useItem', item: 'MOON_STONE', species: 'CLEFAIRY' }]);
  expect(state.party.map((p) => p.species)).toEqual(['JIGGLYPUFF', 'CLEFABLE']);
});

test('a moon stone for a name Alexa did not catch says so', () => {
  const start = inBag({ kind: 'travel' }, { party: [plain('CLEFAIRY', 12)], bag: stones });
  const { state, reply } = play(start, [{ type: 'useItem', item: 'MOON_STONE', species: null }]);
  expect(state).toEqual(start);
  expect(text(reply)).toContain('That is not a valid pokemon.');
});
