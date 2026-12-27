import { expect, test } from 'vitest';
import type { Pokemon } from '../../src/engine/rules/pokemon';
import type { GameInput, GameState } from '../../src/engine/types';
import { adventure, deepFreeze, plain, play, text } from './helpers';

const open: GameInput = { type: 'openBox' };
const inCenter = (overrides: Partial<GameState> = {}) =>
  deepFreeze(adventure({ location: 'VIRIDIAN_CITY', scene: { kind: 'center' }, ...overrides }));
const boxOf = (count: number) => Array.from({ length: count }, (_, i) => plain('PIDGEY', Math.min(i + 2, 100)));
const levels = (pokemon: Pokemon[]) => pokemon.map((p) => `${p.species} ${p.level}`);
const said = (state: GameState, ...inputs: GameInput[]) => text(play(state, inputs).reply);

test('an empty box says so and stays in the Center', () => {
  const { state, reply } = play(inCenter(), [open]);
  expect(text(reply)).toContain('Your box is empty.');
  expect(state.scene).toEqual({ kind: 'box', page: 0 });
});

test('up to six Pokémon are read at once', () => {
  const heard = said(inCenter({ box: boxOf(6) }), open);
  expect(heard).toContain('You have 6 Pokemon in your box: level 2 pidgey, level 3 pidgey,');
  expect(heard).toContain('and level 7 pidgey.');
  expect(heard).not.toContain('next');
});

test('next reads on, then starts again', () => {
  const start = inCenter({ box: boxOf(7) });
  expect(said(start, open)).toContain('Say next to hear more');
  const second = play(start, [open, { type: 'next' }]);
  expect(second.state.scene).toEqual({ kind: 'box', page: 1 });
  expect(text(second.reply)).toContain('level 8 pidgey');
  expect(text(second.reply)).not.toContain('level 2 pidgey');
  expect(text(second.reply)).not.toContain('Say next');
  expect(play(second.state, [{ type: 'next' }]).state.scene).toEqual({ kind: 'box', page: 0 });
});

test('a full box can be heard to the end', () => {
  let { state, reply } = play(inCenter({ box: boxOf(100) }), [open]);
  let pages = 1;
  while (text(reply).includes('Say next') && pages < 50) {
    ({ state, reply } = play(state, [{ type: 'next' }]));
    pages++;
  }
  expect(pages).toBe(17);
  expect(text(reply)).toContain('level 100 pidgey');
});

test('leaving the box goes back to the Center', () => {
  for (const type of ['goBack', 'leave', 'no'] as const) {
    expect(play(inCenter(), [open, { type }]).state.scene).toEqual({ kind: 'center' });
  }
});

test('withdrawing takes the strongest of a kind', () => {
  const box = [plain('RATTATA', 9), plain('PIDGEY', 3), plain('PIDGEY', 8), plain('PIDGEY', 5)];
  const { state, reply } = play(inCenter({ box }), [open, { type: 'withdraw', species: 'PIDGEY' }]);
  expect(levels(state.party)).toEqual(['BULBASAUR 5', 'PIDGEY 8']);
  expect(levels(state.box)).toEqual(['RATTATA 9', 'PIDGEY 3', 'PIDGEY 5']);
  expect(text(reply)).toContain('Your level 8 pidgey joined your party.');
});

test('withdrawing needs room, and a Pokémon that is there', () => {
  const full = inCenter({ party: boxOf(6), box: [plain('RATTATA', 9)] });
  const refused = play(full, [open, { type: 'withdraw', species: 'RATTATA' }]);
  expect(refused.state).toMatchObject({ party: full.party, box: full.box });
  expect(text(refused.reply)).toContain('Your party is full.');
  const start = inCenter({ box: [plain('RATTATA', 9)] });
  expect(said(start, open, { type: 'withdraw', species: 'PIDGEY' })).toContain('There is no pidgey in your box.');
  expect(said(start, open, { type: 'withdraw' })).toContain('Which Pokemon');
});

test('depositing the lead puts the first healthy Pokémon in front', () => {
  const party = [plain('BULBASAUR', 9), plain('PIDGEY', 4, { hp: 0 }), plain('RATTATA', 6)];
  const { state, reply } = play(inCenter({ party }), [open, { type: 'deposit', species: 'BULBASAUR' }]);
  expect(levels(state.party)).toEqual(['RATTATA 6', 'PIDGEY 4']);
  expect(levels(state.box)).toEqual(['BULBASAUR 9']);
  expect(text(reply)).toContain('Your level 9 bulbasaur was sent to your box.');
});

test('the last Pokémon able to battle must stay', () => {
  const party = [plain('BULBASAUR', 9), plain('PIDGEY', 4, { hp: 0 })];
  const start = inCenter({ party });
  const { state, reply } = play(start, [open, { type: 'deposit', species: 'BULBASAUR' }]);
  expect(levels(state.party)).toEqual(['BULBASAUR 9', 'PIDGEY 4']);
  expect(text(reply)).toContain('Your party needs a Pokemon that can battle.');
  const fainted = play(start, [open, { type: 'deposit', species: 'PIDGEY' }]);
  expect(levels(fainted.state.party)).toEqual(['BULBASAUR 9']);
});

test('of two of a kind, the strongest that may leave is deposited', () => {
  const party = [plain('PIDGEY', 9), plain('PIDGEY', 4, { hp: 0 })];
  const { state } = play(inCenter({ party }), [open, { type: 'deposit', species: 'PIDGEY' }]);
  expect(levels(state.party)).toEqual(['PIDGEY 9']);
  expect(levels(state.box)).toEqual(['PIDGEY 4']);
});

test('depositing needs room, and a Pokémon in the party', () => {
  const party = [plain('BULBASAUR', 9), plain('PIDGEY', 4)];
  const full = play(inCenter({ party, box: boxOf(100) }), [open, { type: 'deposit', species: 'PIDGEY' }]);
  expect(full.state.box).toHaveLength(100);
  expect(full.state.party).toHaveLength(2);
  expect(text(full.reply)).toContain('Your box is full.');
  expect(said(inCenter({ party }), open, { type: 'deposit', species: 'RATTATA' })).toContain(
    'There is no rattata in your party.',
  );
});

test('withdrawing and depositing also work straight from the Center', () => {
  const start = inCenter({ box: [plain('RATTATA', 9)] });
  const { state } = play(start, [{ type: 'withdraw', species: 'RATTATA' }]);
  expect(levels(state.party)).toEqual(['BULBASAUR 5', 'RATTATA 9']);
  expect(state.scene).toEqual({ kind: 'box', page: 0 });
});

test('the page moves back when it empties', () => {
  const box = [...boxOf(6), plain('RATTATA', 9)];
  const { state } = play(inCenter({ box }), [open, { type: 'next' }, { type: 'withdraw', species: 'RATTATA' }]);
  expect(state.scene).toEqual({ kind: 'box', page: 0 });
});

test('the box is only in Pokémon Centers', () => {
  for (const kind of ['travel', 'mart'] as const) {
    for (const input of [open, { type: 'withdraw', species: 'PIDGEY' }, { type: 'deposit' }] satisfies GameInput[]) {
      const start = adventure({ location: 'VIRIDIAN_CITY', scene: { kind } });
      const { state, reply } = play(start, [input]);
      expect(state).toEqual(start);
      expect(text(reply)).toContain('You can only use your box in a Pokemon Center.');
    }
  }
});

test('the Center mentions the box', () => {
  const start = adventure({ location: 'VIRIDIAN_CITY' });
  expect(said(start, { type: 'visitCenter' })).toContain('box');
  expect(said(start, { type: 'visitCenter' }, { type: 'yes' })).toContain('box');
});

test('withdraw means the move in battle, and the command at the box', () => {
  const party = [plain('SQUIRTLE', 20, { moves: [{ id: 'WITHDRAW', pp: 40 }] })];
  const mine = { stages: { atk: 0, def: 0, spatk: 0, spdef: 0, speed: 0, acc: 0, evasion: 0 }, seeded: false };
  const foe = { ...mine, party: [plain('PIDGEY', 5)] };
  const battle = { kind: 'wild', opponentName: 'wild', foe, mine } as const;
  const fighting = adventure({ party, scene: { kind: 'battle', menu: 'moves', battle } });
  expect(said(fighting, { type: 'withdraw' })).toContain("Red's squirtle used withdraw!");

  const learning = adventure({
    party: [{ ...party[0], pending: { moves: ['BITE'] } } as Pokemon],
    scene: { kind: 'learnMove', index: 0, move: 'BITE' },
  });
  expect(said(learning, { type: 'withdraw' })).toContain('Squirtle forgot withdraw, and learned bite!');

  for (const kind of ['center', 'box'] as const) {
    const scene = kind === 'box' ? { kind, page: 0 } : { kind };
    expect(said(inCenter({ scene }), { type: 'move', move: 'WITHDRAW' })).toContain('Which Pokemon');
  }
});

test('a name on its own answers which Pokémon', () => {
  const start = inCenter({ party: [plain('BULBASAUR', 9), plain('PIDGEY', 4)], box: [plain('RATTATA', 9)] });
  const deposited = play(start, [{ type: 'deposit' }, { type: 'pokemon', species: 'PIDGEY' }]);
  expect(levels(deposited.state.party)).toEqual(['BULBASAUR 9']);
  expect(deposited.state.scene).toEqual({ kind: 'box', page: 0 });
  const withdrawn = play(start, [open, { type: 'withdraw' }, { type: 'pokemon', species: 'RATTATA' }]);
  expect(levels(withdrawn.state.party)).toEqual(['BULBASAUR 9', 'PIDGEY 4', 'RATTATA 9']);
  // Without a question, a name could mean either.
  const unasked = play(start, [open, { type: 'pokemon', species: 'PIDGEY' }]);
  expect(unasked.state.party).toEqual(start.party);
});
