import { expect, test } from 'vitest';
import { seededRng } from '../../src/engine/rng';
import { freshSide } from '../../src/engine/rules/battle';
import { newGame, prompt } from '../../src/engine/step';
import { adventure, everyScene, plain, play, text } from './helpers';

const saved = adventure({ money: 50 });

test('launching with a save offers to continue, and yes goes back to it', () => {
  const launched = play(saved, [{ type: 'launch' }]);
  expect(text(launched.reply)).toContain('Welcome back, Red!');
  const { state, reply } = play(launched.state, [{ type: 'yes' }]);
  expect(state).toEqual(saved);
  expect(text(reply)).toBe(`You are at route 1. ${text(prompt(saved))}`);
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

test('resuming a battle says who it is against', () => {
  for (const kind of ['wild', 'trainer'] as const) {
    const foe = { party: [plain('PIDGEY', 4)], ...freshSide() };
    const battle = { kind, opponentName: 'Jill', foe, mine: freshSide() };
    const state = adventure({ scene: { kind: 'battle', menu: 'main', battle } });
    const who = kind === 'wild' ? 'a wild level 4 pidgey' : "Jill's level 4 pidgey";
    const inBag = { ...state, scene: { kind: 'bag' as const, from: state.scene } };
    for (const saved of [state, inBag]) {
      const { reply } = play(saved, [{ type: 'launch' }, { type: 'yes' }]);
      expect(text(reply)).toContain(`Your bulbasaur is battling ${who}.`);
    }
  }
});

test('resuming the story adds nothing before there is anywhere to be', () => {
  const story = adventure({ party: [], scene: { kind: 'chooseStarter' } });
  expect(play(story, [{ type: 'launch' }, { type: 'yes' }]).reply.lines).toEqual(prompt(story));
});

test('quitting during a question asks it again', () => {
  for (const scene of ['learnMove', 'evolve']) {
    const state = everyScene().find((candidate) => candidate.scene.kind === scene);
    if (!state) throw new Error('unreachable');
    const { state: after, reply } = play(state, [{ type: 'stop' }, { type: 'launch' }, { type: 'yes' }]);
    expect(after).toEqual(state);
    expect(text(reply)).toContain(text(prompt(state)));
  }
});
