import { expect, test } from 'vitest';
import { freshSide } from '../../src/engine/rules/battle';
import { heal } from '../../src/engine/rules/pokemon';
import { adventure, plain, play, text } from './helpers';

const doomed = () => plain('RATTATA', 3, { hp: 1, status: { kind: 'POISON' } });

const losing = (kind: 'rival' | 'trainer', money: number) =>
  adventure({
    money,
    party: [doomed()],
    lastCity: 'VIRIDIAN_CITY',
    scene: {
      kind: 'battle',
      menu: 'main',
      battle: {
        kind,
        opponentName: 'Blue',
        foe: { party: [plain('SQUIRTLE', 50, { moves: [{ id: 'GROWL', pp: 40 }] })], ...freshSide() },
        mine: freshSide(),
      },
    },
  });

test('losing the first battle costs nothing', () => {
  const lost = play(losing('rival', 100), [{ type: 'move', move: 'TACKLE' }]);
  expect(lost.state.scene).toEqual({ kind: 'blackout', free: true });
  const { state, reply } = play(lost.state, [{ type: 'yes' }]);
  expect(state.money).toBe(100);
  expect(state.location).toBe('ROUTE_1');
  expect(state.party).toEqual([heal(doomed())]);
  expect(text(reply)).toContain('Yeah! Am I great or what!');
});

test('a later blackout costs a third of the money and returns to the last city', () => {
  const lost = play(losing('trainer', 100), [{ type: 'move', move: 'TACKLE' }]);
  expect(text(lost.reply)).toContain('Red dropped 33 PokieDollars and ran off!');
  const { state } = play(lost.state, [{ type: 'yes' }]);
  expect(state.money).toBe(67);
  expect(state.location).toBe('VIRIDIAN_CITY');
  expect(state.party).toEqual([heal(doomed())]);
  expect(state.scene).toEqual({ kind: 'travel' });
});

test('giving up after a blackout says goodbye and keeps the game', () => {
  const { state, reply } = play(adventure({ scene: { kind: 'blackout', free: false } }), [{ type: 'no' }]);
  expect(reply.end).toBe(true);
  expect(state.scene).toEqual({ kind: 'blackout', free: false });
});
