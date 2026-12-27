import { expect, test } from 'vitest';
import { seededRng } from '../../src/engine/rng';
import { step } from '../../src/engine/step';
import type { GameState } from '../../src/engine/types';
import { upgrade } from '../../src/engine/upgrade';
import { adventure, everyScene, plain } from './helpers';

/** A game as version 1 saved it. */
function version1({ badges: _, beaten: __, rivalStarter: ___, ...state }: GameState): unknown {
  const saved = structuredClone({ ...state, version: 1 });
  if (saved.scene.kind === 'battle') {
    for (const side of [saved.scene.battle.mine, saved.scene.battle.foe])
      Reflect.deleteProperty(side.stages, 'evasion');
  }
  return saved;
}

test('every version 1 scene upgrades and carries on', () => {
  for (const state of everyScene()) {
    const upgraded = upgrade(version1(state));
    expect(upgraded).toMatchObject({ version: 3, badges: [], beaten: [], scene: { kind: state.scene.kind } });
    if (!upgraded) throw new Error('unreachable');
    for (const type of ['launch', 'yes', 'fight', 'run'] as const) {
      expect(step(upgraded, { type }, seededRng(1)).reply.lines.length).toBeGreaterThan(0);
    }
  }
});

test.each([
  [{ party: [plain('IVYSAUR', 20)] }, 'CHARMANDER'],
  [{ party: [plain('PIDGEY', 5), plain('SQUIRTLE', 20)] }, 'BULBASAUR'],
  [{ party: [plain('PIDGEY', 5)], box: [plain('CHARIZARD', 40)] }, 'SQUIRTLE'],
  [{ party: [plain('PIKACHU', 5)] }, 'EEVEE'],
  [{ party: [plain('PIDGEY', 5)] }, null],
  [{ party: [] }, null],
])('the rival gets the starter he must have chosen: %#', (overrides, expected) => {
  expect(upgrade(version1(adventure(overrides)))?.rivalStarter).toBe(expected);
});

test('a current save is left as it is', () => {
  const state = adventure({ badges: ['BOULDER'], rivalStarter: 'EEVEE' });
  expect(upgrade(state)).toEqual(state);
});

test.each([[undefined], [null], ['x'], [{}], [{ version: 99 }], [{ version: '1' }]])('%j is unreadable', (saved) => {
  expect(upgrade(saved)).toBeNull();
});

test('a version 2 game with the rival waiting carries on, however deep that is', () => {
  const waiting = { kind: 'rivalChallenge' };
  const current = { kind: 'challenge', id: 'RIVAL_22' };
  const scenes = [
    [waiting, current],
    [
      { kind: 'resume', next: { kind: 'bag', from: waiting } },
      { kind: 'resume', next: { kind: 'bag', from: current } },
    ],
    [
      { kind: 'confirmReset', next: waiting },
      { kind: 'confirmReset', next: current },
    ],
  ];
  for (const [scene, expected] of scenes) {
    const saved = { ...adventure({ badges: ['BOULDER'], location: 'ROUTE_22' }), version: 2, scene };
    expect(upgrade(saved)).toEqual({ ...saved, version: 3, scene: expected });
  }
});
