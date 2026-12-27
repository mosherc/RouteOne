import { expect, test } from 'vitest';
import { render } from '../../src/alexa/render';
import { seededRng } from '../../src/engine/rng';
import { newGame, prompt, step } from '../../src/engine/step';
import type { GameInput, Voice } from '../../src/engine/types';
import { everyScene } from '../engine/helpers';

const URL = 'https://audio.example.com';
const say = (text: string, voice: Voice = 'narrator') => render([{ say: text, voice }], URL);

test('text is escaped', () => {
  expect(say('A&B <x>')).toBe('A&amp;B &lt;x&gt;');
});

test.each<[Voice, string]>([
  ['narrator', 'Hi'],
  [{ as: 'oak', name: 'Matthew' }, '<voice name="Matthew">Hi</voice>'],
  [{ as: 'oak', name: 'Takumi' }, '<voice name="Takumi">Hi</voice>'],
  [{ as: 'rival', gender: 'boy' }, '<prosody rate="fast"><voice name="Geraint">Hi</voice></prosody>'],
  [{ as: 'rival', gender: 'girl' }, '<prosody rate="fast"><voice name="Amy">Hi</voice></prosody>'],
  [{ as: 'player', gender: 'boy' }, '<voice name="Justin">Hi</voice>'],
  [{ as: 'player', gender: 'girl' }, '<voice name="Salli">Hi</voice>'],
  ['mom', '<voice name="Joanna">Hi</voice>'],
  ['nurse', '<voice name="Mizuki">Hi</voice>'],
  ['mart', '<prosody rate="fast"><voice name="Russell">Hi</voice></prosody>'],
  [{ trainer: 'Brian' }, '<voice name="Brian">Hi</voice>'],
])('the original voice speaks for %j', (voice, expected) => {
  expect(say('Hi', voice)).toBe(expected);
});

test('sounds and pauses', () => {
  expect(render([{ sound: 'heal' }, { pause: true }], URL)).toBe(
    '<audio src="https://audio.example.com/pokecenter.mp3"/> <break/>',
  );
  expect(render([{ sound: 'ballShake' }], URL)).toBe(
    '<audio src="https://audio.example.com/pokeball-shake-48.mp3"/><break time="1s"/>',
  );
});

test('every scene and story reply fits in one Alexa response', () => {
  const name = 'Maximiliana';
  const inputs: GameInput[] = [
    { type: 'launch' },
    { type: 'gender', value: 'girl' },
    { type: 'name', value: name },
    { type: 'name', value: 'Bartholomew' },
    { type: 'gender', value: 'girl' },
    { type: 'yes' },
    { type: 'yes' },
    { type: 'pokemon', species: 'PIKACHU' },
    { type: 'yes' },
  ];
  const rng = seededRng(1);
  let state = newGame(rng);
  const spoken: string[] = [];
  for (const input of inputs) {
    const result = step(state, input, rng);
    state = result.state;
    spoken.push(render(result.reply.lines, URL));
  }
  for (const scene of everyScene()) {
    spoken.push(render(prompt(scene), URL), render(step(scene, { type: 'checkPokemon' }, rng).reply.lines, URL));
  }
  for (const ssml of spoken) {
    expect(ssml.length).toBeLessThan(8000);
    expect(ssml.match(/<audio/g)?.length ?? 0).toBeLessThanOrEqual(5);
  }
});

test('pitch is never used, because Alexa does not allow it together with a voice', () => {
  for (const scene of everyScene()) expect(render(prompt(scene), URL)).not.toContain('pitch');
});
