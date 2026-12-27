import { expect, test } from 'vitest';
import { seededRng } from '../../src/engine/rng';
import { newGame, prompt } from '../../src/engine/step';
import { adventure, everyScene, play, text } from './helpers';

const saved = adventure({ money: 50 });

test('launching with a save offers to continue, and yes goes back to it', () => {
  const launched = play(saved, [{ type: 'launch' }]);
  expect(text(launched.reply)).toContain('Welcome back, Red!');
  const { state, reply } = play(launched.state, [{ type: 'yes' }]);
  expect(state).toEqual(saved);
  expect(reply.lines).toEqual(prompt(saved));
});

test('declining to continue asks before erasing', () => {
  const { state } = play(saved, [{ type: 'launch' }, { type: 'no' }]);
  expect(state).toEqual({ ...saved, scene: { kind: 'confirmReset', next: saved.scene } });
  expect(play(state, [{ type: 'no' }]).state).toEqual(saved);
});

test('start over needs a yes', () => {
  const asked = play(saved, [{ type: 'startOver' }]);
  expect(asked.state.money).toBe(50);
  expect(play(asked.state, [{ type: 'no' }]).state).toEqual(saved);
  const fresh = play(asked.state, [{ type: 'yes' }]);
  expect(fresh.state).toMatchObject({ player: { name: '' }, party: [], money: 0, scene: { kind: 'askGender' } });
  expect(text(fresh.reply)).toContain('Welcome to the world of Pokémon!');
});

test('launching repeatedly does not nest', () => {
  const { state } = play(saved, [{ type: 'launch' }, { type: 'launch' }, { type: 'startOver' }, { type: 'launch' }]);
  expect(state.scene).toEqual({ kind: 'resume', next: saved.scene });
});

test('before the player has a name, launching starts fresh', () => {
  const { state, reply } = play(newGame(seededRng(1)), [{ type: 'gender', value: 'girl' }, { type: 'launch' }]);
  expect(state.scene).toEqual({ kind: 'askGender' });
  expect(text(reply)).toContain('Hello, there!');
});

test('a game command answers the offer to continue', () => {
  const { state } = play(saved, [{ type: 'launch' }, { type: 'goTo', location: 'VIRIDIAN_CITY' }]);
  expect(state.location).toBe('VIRIDIAN_CITY');
});

test('every scene with a named player can be resumed', () => {
  for (const state of everyScene().filter((s) => s.player.name && !['resume', 'confirmReset'].includes(s.scene.kind))) {
    expect(play(state, [{ type: 'launch' }, { type: 'yes' }]).state).toEqual(state);
  }
});
