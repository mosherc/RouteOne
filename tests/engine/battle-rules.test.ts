import { expect, test } from 'vitest';
import type { MoveId, StatusKind } from '../../src/engine/data/moves';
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

// ---- Status effects and special kinds of move

/** Dice that always land on the same number: 0 makes every chance happen, 0.999 makes none. */
const always = (value: number) => scriptedRng(Array(60).fill(value));
const LUCKY = 0;
const UNLUCKY = 0.999;

/** One turn between slow Pokémon that would otherwise only growl. */
function exchange(
  move: MoveId,
  { mine = {}, foe = {}, foeMove = 'GROWL' as MoveId, roll = LUCKY, start = {} as Partial<Battle> } = {},
) {
  const me = plain('CHARMANDER', 30, { moves: knows(move), ...(mine as Partial<Pokemon>) });
  const them = plain('SLOWBRO', 30, { moves: knows(foeMove), ...(foe as Partial<Pokemon>) });
  return playTurn(battle(them, start), [me], move, always(roll));
}
const damageTo = (to: 'mine' | 'foe', events: BattleEvent[]) =>
  events.reduce((sum, e) => sum + (e.type === 'damage' && e.to === to ? e.amount : 0), 0);
const status = (kind: StatusKind) => ({ status: { kind } });

test('a move with priority goes first, whatever the speeds', () => {
  const quick = exchange('GROWL', { foeMove: 'QUICK_ATTACK' });
  expect(order(quick.events)).toEqual(['foe', 'mine']);
  expect(order(exchange('GROWL').events)).toEqual(['mine', 'foe']);
});

test('multi-hit moves strike two to five times and report the total', () => {
  const counts: Record<number, number> = {};
  const rng = seededRng(4);
  for (let i = 0; i < 4000; i++) {
    const me = plain('CHARMANDER', 5, { moves: knows('FURY_ATTACK') });
    const { events } = playTurn(battle(plain('SLOWBRO', 60, { moves: knows('GROWL') })), [me], 'FURY_ATTACK', rng);
    expect(events.filter((e) => e.type === 'damage').length).toBeLessThanOrEqual(1);
    for (const e of events) if (e.type === 'hits') counts[e.count] = (counts[e.count] ?? 0) + 1;
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  for (const [hits, share] of Object.entries({ 2: 0.375, 3: 0.375, 4: 0.125, 5: 0.125 })) {
    expect((counts[Number(hits)] ?? 0) / total).toBeCloseTo(share, 1);
  }
});

test('multi-hit moves stop when the target faints', () => {
  const { events } = exchange('FURY_ATTACK', { foe: { hp: 1 }, roll: 0.8 });
  expect(events).toContainEqual({ type: 'hits', count: 1 });
  expect(types(events).at(-1)).toBe('fainted');
});

test('some moves land critical hits twice as often', () => {
  const rolledTenPercent = (move: MoveId) =>
    exchange(move, { roll: 0.1 }).events.some((e) => e.type === 'damage' && e.critical);
  expect(rolledTenPercent('SLASH')).toBe(true);
  expect(rolledTenPercent('SCRATCH')).toBe(false);
});

test('flinching only stops a target that has not acted yet', () => {
  const first = exchange('BITE');
  expect(first.events).toContainEqual({ type: 'flinched', who: 'foe' });
  expect(order(first.events)).toEqual(['mine']);

  const last = exchange('BITE', { foeMove: 'QUICK_ATTACK' });
  expect(types(last.events)).not.toContain('flinched');
  const next = playTurn(last.battle, last.party, 'BITE', always(UNLUCKY));
  expect(types(next.events)).not.toContain('flinched');
});

test('low kick hurts heavy targets more', () => {
  const hit = (species: 'PIDGEY' | 'GEODUDE' | 'ONIX') =>
    damageTo(
      'foe',
      playTurn(
        battle(plain(species, 100, { status: { kind: 'SLEEP', turns: 3 } })),
        [plain('MANKEY', 60, { moves: knows('LOW_KICK') })],
        'LOW_KICK',
        always(UNLUCKY),
      ).events,
    );
  expect(hit('ONIX')).toBeGreaterThan(hit('GEODUDE') * 1.5);
  expect(hit('GEODUDE')).toBeGreaterThan(hit('PIDGEY'));
});

test('paralysis slows, and sometimes stops, a Pokémon', () => {
  const sick = { mine: status('PARALYZE') };
  expect(exchange('GROWL', sick).events).toContainEqual({ type: 'paralyzed', who: 'mine' });
  expect(order(exchange('GROWL', { ...sick, roll: UNLUCKY }).events)).toEqual(['foe', 'mine']);
});

test('a burn halves physical damage and hurts each turn', () => {
  const burned = exchange('SCRATCH', { mine: status('BURN'), roll: 0.5 });
  const healthy = exchange('SCRATCH', { roll: 0.5 });
  expect(damageTo('foe', burned.events)).toBeLessThan(damageTo('foe', healthy.events) * 0.65);
  const eighth = Math.floor(maxHp(plain('CHARMANDER', 30)) / 8);
  expect(burned.events).toContainEqual({ type: 'residual', on: 'mine', cause: 'BURN', amount: eighth });
  const special = (mine: object) => damageTo('foe', exchange('EMBER', { mine, roll: 0.5 }).events);
  expect(special(status('BURN'))).toBe(special({}));
});

test('a frozen Pokémon does nothing until it thaws, and then acts', () => {
  const stuck = exchange('GROWL', { mine: status('FREEZE'), roll: 0.5 });
  expect(stuck.events).toContainEqual({ type: 'frozen', who: 'mine' });
  expect(order(stuck.events)).toEqual(['foe']);
  const free = exchange('GROWL', { mine: status('FREEZE'), roll: 0.1 });
  expect(free.events).toContainEqual({ type: 'thawed', who: 'mine' });
  expect(order(free.events)).toContain('mine');
  expect(free.party[0]?.status).toBeNull();
});

test('a confused Pokémon hits itself half the time, for two to five turns', () => {
  const start = { mine: { ...freshSide(), confused: 3 } };
  const hurt = exchange('GROWL', { start, roll: 0.4 });
  expect(types(hurt.events)).toEqual(expect.arrayContaining(['confused', 'hurtItself']));
  expect(order(hurt.events)).toEqual(['foe']);
  expect(hurt.battle.mine.confused).toBe(2);
  expect(order(exchange('GROWL', { start, roll: 0.6 }).events)).toContain('mine');

  const clear = exchange('GROWL', { start: { mine: { ...freshSide(), confused: 1 } }, roll: 0.4 });
  expect(clear.events).toContainEqual({ type: 'snappedOut', who: 'mine' });
  expect(order(clear.events)).toContain('mine');

  const lengths = new Set<number | undefined>();
  for (let seed = 0; seed < 200; seed++) {
    // Slowbro is slower, so its first confused turn has already passed.
    const them = battle(plain('SLOWBRO', 30, { moves: knows('GROWL') }));
    const me = plain('CHARMANDER', 30, { moves: knows('CONFUSE_RAY') });
    lengths.add(playTurn(them, [me], 'CONFUSE_RAY', seededRng(seed)).battle.foe.confused);
  }
  expect([...lengths].sort()).toEqual([1, 2, 3, 4]);
});

test('a confused Pokémon can knock itself out', () => {
  const { events } = exchange('GROWL', {
    mine: { hp: 1 },
    start: { mine: { ...freshSide(), confused: 3 } },
    roll: 0.4,
  });
  expect(events).toContainEqual({ type: 'hurtItself', who: 'mine', amount: 1 });
  expect(events.at(-1)).toEqual({ type: 'fainted', who: 'mine' });
});

test.each([
  ['WILL_O_WISP', 'CHARMANDER'],
  ['EMBER', 'CHARMANDER'],
  ['ICE_BEAM', 'DEWGONG'],
  ['POISON_POWDER', 'MAGNEMITE'],
  ['POISON_STING', 'WEEDLE'],
  ['THUNDER_WAVE', 'GEODUDE'],
] as const)('%s cannot give %s a status', (move, species) => {
  const them = plain(species, 60, { moves: knows('GROWL') });
  const { battle: after, events } = playTurn(
    battle(them),
    [plain('CHARMANDER', 5, { moves: knows(move) })],
    move,
    always(LUCKY),
  );
  expect(after.foe.party[0]?.status).toBeNull();
  // Only a move that does nothing else says that it failed.
  const statusMove = ['WILL_O_WISP', 'POISON_POWDER', 'THUNDER_WAVE'].includes(move);
  expect(types(events).includes('failed')).toBe(statusMove);
});

test('side effects happen by chance, and say nothing when they do not', () => {
  expect(exchange('EMBER').events).toContainEqual({ type: 'status', on: 'foe', status: 'BURN' });
  expect(types(exchange('EMBER', { roll: 0.5 }).events)).not.toEqual(expect.arrayContaining(['failed']));
  expect(types(exchange('EMBER', { roll: 0.5 }).events)).not.toContain('status');
  expect(exchange('METAL_CLAW').events).toContainEqual({ type: 'stage', on: 'mine', stat: 'atk', change: 1 });
  expect(types(exchange('METAL_CLAW', { roll: 0.5 }).events.filter((e) => 'on' in e && e.on === 'mine'))).toEqual([
    'stage', // the foe's growl
  ]);
});

test('side effects do not reach a target that fainted or is immune', () => {
  expect(types(exchange('EMBER', { foe: { hp: 1 } }).events)).not.toContain('status');
  const ghost = battle(plain('GASTLY', 60, { moves: knows('GROWL') }));
  const { events } = playTurn(
    ghost,
    [plain('RATTATA', 5, { moves: knows('HYPER_FANG') })],
    'HYPER_FANG',
    always(LUCKY),
  );
  expect(types(events)).not.toContain('flinched');
});

test('evasion makes moves miss, and some moves never miss', () => {
  const dodgy = battle(plain('SLOWBRO', 30, { moves: knows('GROWL') }));
  dodgy.foe.stages.evasion = 6;
  const attack = (move: MoveId) =>
    types(playTurn(dodgy, [plain('CHARMANDER', 30, { moves: knows(move) })], move, always(0.5)).events);
  expect(attack('SCRATCH')).toContain('missed');
  expect(attack('SWIFT')).not.toContain('missed');
});

test('a battle saved before evasion and confusion existed carries on', () => {
  const old = battle(plain('SLOWBRO', 30, { moves: knows('SCRATCH') }));
  for (const side of [old.foe, old.mine]) Reflect.deleteProperty(side.stages, 'evasion');
  const { events, battle: after } = playTurn(old, [plain('CHARMANDER', 30)], 'DOUBLE_TEAM', always(0.5));
  expect(types(events)).not.toContain('missed');
  expect(after.mine.stages.evasion).toBe(1);
});

test('a turn never knocks out both sides, burns included', () => {
  const { events } = exchange('GROWL', { mine: { hp: 1, ...status('BURN') }, foe: { hp: 1, ...status('BURN') } });
  expect(types(events).filter((t) => t === 'fainted')).toHaveLength(1);
});

const use = (mine: Pokemon, foe: Pokemon, move: MoveId, overrides: Partial<Battle> = {}) =>
  playTurn(
    battle(foe, overrides),
    [{ ...mine, moves: knows(move) }],
    move,
    scriptedRng([0, 0, 0, ...Array(20).fill(0.5)]),
  );
const sleeper = (species: 'EEVEE' | 'GASTLY', level: number) =>
  plain(species, level, { status: { kind: 'SLEEP', turns: 3 } });

test('draining moves give half of the damage back, up to full health', () => {
  const { events, party } = use(plain('ODDISH', 30, { hp: 10 }), sleeper('EEVEE', 30), 'ABSORB');
  const damage = events.find((e) => e.type === 'damage');
  if (damage?.type !== 'damage') throw new Error('No damage');
  const half = Math.floor(damage.amount / 2);
  expect(half).toBeGreaterThan(1);
  expect(events).toContainEqual({ type: 'healed', who: 'mine', amount: half });
  expect(party[0]?.hp).toBe(10 + half);
  expect(types(use(plain('ODDISH', 30), sleeper('EEVEE', 30), 'ABSORB').events)).not.toContain('healed');
});

test('recover restores half of the hit points, and fails at full health', () => {
  const staryu = plain('STARYU', 30, { hp: 1 });
  const { party, events } = use(staryu, sleeper('EEVEE', 30), 'RECOVER');
  expect(party[0]?.hp).toBe(1 + Math.floor(maxHp(staryu) / 2));
  expect(types(events)).toContain('healed');
  expect(types(use(plain('STARYU', 30), sleeper('EEVEE', 30), 'RECOVER').events)).toContain('failed');
});

test('teleport ends a wild battle at once, and fails against a trainer', () => {
  const abra = plain('ABRA', 30);
  const slow = plain('EEVEE', 5, { moves: knows('TACKLE') });
  expect(use(abra, slow, 'TELEPORT').events).toEqual([
    { type: 'used', by: 'mine', move: 'TELEPORT' },
    { type: 'fled', who: 'mine' },
  ]);
  expect(types(use(abra, slow, 'TELEPORT', { kind: 'trainer' }).events)).toEqual(expect.arrayContaining(['failed']));
});

test('self destruct makes the user faint, whether or not it does anything', () => {
  for (const foe of [sleeper('EEVEE', 60), sleeper('GASTLY', 60)]) {
    const { party, events, battle: after } = use(plain('GEODUDE', 30), foe, 'SELF_DESTRUCT');
    expect(party[0]?.hp).toBe(0);
    expect(events).toContainEqual({ type: 'fainted', who: 'mine' });
    expect(after.foe.party[0]?.hp === foe.hp).toBe(foe.species === 'GASTLY');
  }
});

test('self destruct halves the defense of its target', () => {
  const amount = (move: MoveId) => {
    const hit = use(plain('GEODUDE', 30), sleeper('EEVEE', 100), move).events.find((e) => e.type === 'damage');
    return hit?.type === 'damage' ? hit.amount : 0;
  };
  // Egg Bomb has half the power, so four times the damage means that defense was halved.
  expect(amount('SELF_DESTRUCT') / amount('EGG_BOMB')).toBeGreaterThan(3.5);
});
