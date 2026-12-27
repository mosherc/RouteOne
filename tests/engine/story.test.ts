import { describe, expect, test } from 'vitest';
import { seededRng } from '../../src/engine/rng';
import { newGame, prompt, step } from '../../src/engine/step';
import type { GameInput } from '../../src/engine/types';
import legacy from '../fixtures/legacy-story.json';
import { adventure, deepFreeze, everyScene, play, text } from './helpers';

const plainText = (ssml: string) =>
  ssml
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const start = newGame(seededRng(1));
const intro: GameInput[] = [
  { type: 'launch' },
  { type: 'gender', value: 'boy' },
  { type: 'name', value: 'Red' },
  { type: 'name', value: 'Blue' },
  { type: 'gender', value: 'boy' },
];

test('the story matches the original', () => {
  const steps: [string, GameInput][] = [
    ['launch', { type: 'launch' }],
    ['gender', { type: 'gender', value: 'boy' }],
    ['name', { type: 'name', value: 'Red' }],
    ['', { type: 'name', value: 'Blue' }],
    ['rivalName', { type: 'gender', value: 'boy' }],
    ['toLab', { type: 'yes' }],
    ['toGrass', { type: 'yes' }],
    ['choose', { type: 'pokemon', species: 'BULBASAUR' }],
    ['confirm', { type: 'yes' }],
  ];
  const rng = seededRng(1);
  let state = start;
  for (const [name, input] of steps) {
    const result = step(state, input, rng);
    state = result.state;
    if (!name) continue;
    const original = legacy.find((entry) => entry.step === name);
    expect(text(result.reply), name).toBe(plainText(original?.speech ?? ''));
  }
  expect(state.scene).toMatchObject({ kind: 'battle', menu: 'main', battle: { kind: 'rival', opponentName: 'Blue' } });
  expect(state.party.map((p) => [p.species, p.level])).toEqual([['BULBASAUR', 5]]);
});

test('the rival is spoken of by the chosen gender', () => {
  const girl = play(start, [...intro.slice(0, 4), { type: 'gender', value: 'girl' }]);
  expect(text(girl.reply)).toContain('I forgot she is a girl!');
  expect(text(play(girl.state, [{ type: 'yes' }]).reply)).toContain('in the lab and she says');
});

test('the rival cannot share the name of the player', () => {
  const { state } = play(start, [...intro.slice(0, 3), { type: 'name', value: 'RED' }]);
  expect(state.scene).toEqual({ kind: 'askRivalName' });
  expect(state.rival.name).toBe('');
});

test.each([[{ type: 'pokemon' }], [{ type: 'pokemon', species: 'RATTATA' }]] satisfies [GameInput][])(
  'an unavailable starter re-prompts: %j',
  (input) => {
    const state = deepFreeze(play(start, [...intro, { type: 'yes' }, { type: 'yes' }]).state);
    const result = step(state, input, seededRng(1));
    expect(result.state).toEqual(state);
    expect(text(result.reply)).toContain("This isn't Digimon");
  },
);

test('a starter choice can be changed before confirming', () => {
  const choosing = play(start, [{ type: 'skip' }, { type: 'pokemon', species: 'SQUIRTLE' }, { type: 'no' }]);
  expect(choosing.state.scene).toEqual({ kind: 'chooseStarter' });
  expect(play(choosing.state, [{ type: 'yes' }]).state.party).toEqual([]);
});

test('skip starts as Red against Blue at the starter choice', () => {
  const { state } = play(start, [{ type: 'skip' }]);
  expect(state).toMatchObject({ player: { name: 'Red' }, rival: { name: 'Blue' }, scene: { kind: 'chooseStarter' } });
});

test('a missing name or gender is asked for again', () => {
  expect(play(start, [{ type: 'gender' }]).state.scene.kind).toBe('askGender');
  expect(play(start, [...intro.slice(0, 2), { type: 'name' }]).state.scene.kind).toBe('askName');
  expect(play(start, [...intro.slice(0, 2), { type: 'name', value: '  ' }]).state.scene.kind).toBe('askName');
});

describe('in every scene', () => {
  const scenes = everyScene().map((state) => [JSON.stringify(state.scene).slice(0, 60), deepFreeze(state)] as const);

  test.each(scenes)('unknown and help are answered in %s', (_, state) => {
    for (const type of ['unknown', 'help', 'bicycle', 'checkPokemon'] as const) {
      const result = step(state, { type }, seededRng(1));
      expect(result.state).toEqual(state);
      expect(text(result.reply)).not.toBe('');
      expect(text(result.reply.reprompt)).not.toBe('');
      expect(result.reply.end).toBe(false);
    }
    expect(text(prompt(state))).not.toBe('');
  });

  test.each(scenes)('stop says the original goodbye in %s', (_, state) => {
    const result = step(state, { type: 'stop' }, seededRng(1));
    expect(result.reply.end).toBe(true);
    expect(text(result.reply)).toContain('you go home to mom and live with her forever');
    expect(result.state).toEqual(state);
  });
});

test('checking Pokémon reports level and health', () => {
  const reply = step(adventure(), { type: 'checkPokemon' }, seededRng(1)).reply;
  expect(text(reply)).toContain('Your bulbasaur is level 5 and has 19 out of 19 H P.');
  expect(text(step(start, { type: 'checkPokemon' }, seededRng(1)).reply)).toContain("don't have any Pokemon");
});

test('the rival remembers his starter', () => {
  const choosing = adventure({ party: [], scene: { kind: 'chooseStarter', choice: 'CHARMANDER' } });
  expect(step(choosing, { type: 'yes' }, seededRng(1)).state.rivalStarter).toBe('SQUIRTLE');
});
