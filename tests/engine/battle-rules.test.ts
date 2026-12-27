import { expect, test } from 'vitest';
import type { MoveId } from '../../src/engine/data/moves';
import { type Rng, scriptedRng, seededRng } from '../../src/engine/rng';
import { type Battle, type BattleEvent, freshSide, playTurn } from '../../src/engine/rules/battle';
import { maxHp, type Pokemon } from '../../src/engine/rules/pokemon';
import { deepFreeze, plain } from './helpers';

const knows = (...ids: MoveId[]) => ids.map((id) => ({ id, pp: 40 }));

function battle(foe: Pokemon, overrides: Partial<Battle> = {}): Battle {
  return { kind: 'wild', opponentName: 'wild', foe: { party: [foe], ...freshSide() }, mine: freshSide(), ...overrides };
}

const types = (events: BattleEvent[]) => events.map((e) => e.type);
const order = (events: BattleEvent[]) => events.flatMap((e) => (e.type === 'used' ? [e.by] : []));

test('six growls leave attack at stage -6, and a seventh changes nothing', () => {
  const rng = seededRng(1);
  let state = {
    battle: battle(plain('EEVEE', 50, { moves: knows('GROWTH') })),
    party: [plain('BULBASAUR', 50, { moves: knows('GROWL') })],
  };
  let events: BattleEvent[] = [];
  for (let i = 0; i < 7; i++) {
    const turn = playTurn(state.battle, state.party, 'GROWL', rng);
    state = turn;
    events = turn.events;
    if (i === 5) expect(turn.battle.foe.stages.atk).toBe(-6);
  }
  expect(state.battle.foe.stages).toEqual({ atk: -6, def: 0, spatk: 6, spdef: 0, speed: 0, acc: 0, evasion: 0 });
  expect(events).toContainEqual({ type: 'stage', on: 'foe', stat: 'atk', change: 0 });
});

test('lowered attack lowers damage', () => {
  const hit = (atk: number) => {
    const foe = plain('EEVEE', 50, { moves: knows('SCRATCH') });
    const start = battle(foe);
    start.foe.stages.atk = atk;
    // accuracy, critical, damage roll, after picking the foe's move
    const { events } = playTurn(start, [plain('PIDGEY', 50)], null, scriptedRng([0, 0, 0.9, 0]));
    const damage = events.find((e) => e.type === 'damage');
    return damage?.type === 'damage' ? damage.amount : 0;
  };
  expect(hit(-6)).toBeLessThan(hit(0) / 2);
});

test('the faster side goes first', () => {
  const fast = plain('RATTATA', 20, { moves: knows('GROWL') });
  const slow = plain('SQUIRTLE', 20, { moves: knows('GROWL') });
  expect(order(playTurn(battle(slow), [fast], 'GROWL', seededRng(1)).events)).toEqual(['mine', 'foe']);
  expect(order(playTurn(battle(fast), [slow], 'GROWL', seededRng(1)).events)).toEqual(['foe', 'mine']);
});

test('a fainted side does not attack', () => {
  const { events, battle: after } = playTurn(
    battle(plain('SQUIRTLE', 2, { hp: 1 })),
    [plain('RATTATA', 20, { moves: knows('TACKLE') })],
    'TACKLE',
    seededRng(1),
  );
  expect(order(events)).toEqual(['mine']);
  expect(events.at(-1)).toEqual({ type: 'fainted', who: 'foe' });
  expect(after.foe.party[0]?.hp).toBe(0);
});

test('pp drops by one for the move used on both sides', () => {
  const turn = playTurn(
    battle(plain('SQUIRTLE', 20, { moves: knows('GROWL') })),
    [plain('RATTATA', 20, { moves: knows('TACKLE', 'GROWL') })],
    'GROWL',
    seededRng(1),
  );
  expect(turn.party[0]?.moves).toEqual([
    { id: 'TACKLE', pp: 40 },
    { id: 'GROWL', pp: 39 },
  ]);
  expect(turn.battle.foe.party[0]?.moves).toEqual([{ id: 'GROWL', pp: 39 }]);
});

test('with no pp left the move used is struggle', () => {
  const empty = [{ id: 'GROWL' as const, pp: 0 }];
  const { events, party } = playTurn(
    battle(plain('SQUIRTLE', 20, { moves: empty })),
    [plain('RATTATA', 20, { moves: empty })],
    'GROWL',
    seededRng(1),
  );
  expect(events.filter((e) => e.type === 'used').map((e) => e.move)).toEqual(['STRUGGLE', 'STRUGGLE']);
  expect(party[0]?.moves).toEqual(empty);
});

test('the opponent never picks a move without pp', () => {
  const foe = plain('SQUIRTLE', 20, {
    moves: [
      { id: 'TACKLE', pp: 0 },
      { id: 'GROWL', pp: 5 },
    ],
  });
  for (let seed = 0; seed < 30; seed++) {
    const { events } = playTurn(battle(foe), [plain('RATTATA', 20)], null, seededRng(seed));
    expect(events[0]).toEqual({ type: 'used', by: 'foe', move: 'GROWL' });
  }
});

test('sleep skips one to three turns and then wakes', () => {
  const lengths = new Set<number>();
  for (let seed = 0; seed < 60; seed++) {
    const rng = seededRng(seed);
    let state: { battle: Battle; party: Pokemon[]; events: BattleEvent[] } = {
      battle: battle(plain('SQUIRTLE', 20, { moves: knows('GROWL') })),
      party: [plain('RATTATA', 20, { moves: knows('SLEEP_POWDER', 'GROWL') })],
      events: [],
    };
    state = playTurn(state.battle, state.party, 'SLEEP_POWDER', rng);
    if (!types(state.events).includes('status')) continue;
    let skipped = types(state.events).filter((t) => t === 'asleep').length;
    while (!types(state.events).includes('woke')) {
      state = playTurn(state.battle, state.party, 'GROWL', rng);
      skipped += types(state.events).filter((t) => t === 'asleep').length;
      expect(skipped).toBeLessThanOrEqual(3);
    }
    expect(order(state.events)).toContain('foe');
    expect(state.battle.foe.party[0]?.status).toBeNull();
    lengths.add(skipped);
  }
  expect([...lengths].sort()).toEqual([1, 2, 3]);
});

test('poison takes an eighth of max hp each turn', () => {
  const sick = plain('SQUIRTLE', 20, { moves: knows('GROWL'), status: { kind: 'POISON' } });
  const { events } = playTurn(battle(sick), [plain('RATTATA', 20)], null, seededRng(1));
  expect(events).toContainEqual({ type: 'residual', on: 'foe', cause: 'POISON', amount: Math.floor(maxHp(sick) / 8) });
});

test('poison takes at least one hp and can knock out', () => {
  const sick = plain('SQUIRTLE', 2, { hp: 1, moves: knows('GROWL'), status: { kind: 'POISON' } });
  const { events } = playTurn(battle(sick), [plain('RATTATA', 20)], null, seededRng(1));
  expect(events.slice(-2)).toEqual([
    { type: 'residual', on: 'foe', cause: 'POISON', amount: 1 },
    { type: 'fainted', who: 'foe' },
  ]);
});

test('leech seed drains one side and heals the other', () => {
  const foe = plain('SQUIRTLE', 20, { moves: knows('GROWL') });
  const start = battle(foe);
  start.foe.seeded = true;
  const { events, party } = playTurn(start, [plain('RATTATA', 20, { hp: 10 })], null, seededRng(1));
  const amount = Math.floor(maxHp(foe) / 8);
  expect(events).toContainEqual({ type: 'residual', on: 'foe', cause: 'SEED', amount });
  expect(party[0]?.hp).toBe(10 + amount);
});

test('leech seed and powders fail on Pokémon that resist them', () => {
  const user = plain('IVYSAUR', 20, { moves: knows('LEECH_SEED', 'POISON_POWDER') });
  const target = plain('BULBASAUR', 20, { moves: knows('GROWL') });
  for (const move of ['LEECH_SEED', 'POISON_POWDER'] as const) {
    // speed decides the order; a low accuracy roll hits
    const { events, battle: after } = playTurn(battle(target), [user], move, scriptedRng([0, 0, 0]));
    expect(events).toContainEqual({ type: 'failed', by: 'mine' });
    expect(after.foe.seeded).toBe(false);
    expect(after.foe.party[0]?.status).toBeNull();
  }
});

test('hp stays within bounds and inputs are not mutated', () => {
  const start = deepFreeze(battle(plain('CHARMANDER', 5, { hp: 2 })));
  const party = deepFreeze([plain('VENUSAUR', 60, { moves: knows('SOLAR_BEAM') })]);
  const { battle: after } = playTurn(start, party, 'SOLAR_BEAM', seededRng(1));
  expect(after.foe.party[0]?.hp).toBe(0);
});

test('speed ties are decided at random', () => {
  const twin = () => plain('EEVEE', 20, { moves: knows('GROWL') });
  const first = (rng: Rng) => order(playTurn(battle(twin()), [twin()], 'GROWL', rng).events)[0];
  expect(new Set(Array.from({ length: 40 }, (_, seed) => first(seededRng(seed))))).toEqual(new Set(['mine', 'foe']));
});
