import type { LaunchRequest, Request, ResponseEnvelope, SessionEndedRequest } from 'ask-sdk-model';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createHandler } from '../../src/alexa/handler';
import { type GameStore, UnreadableSaveError } from '../../src/alexa/store';
import { seededRng } from '../../src/engine/rng';
import type { GameState } from '../../src/engine/types';
import { adventure } from '../engine/helpers';
import { envelope, intent, slot } from './helpers';

const LAUNCH: LaunchRequest = { type: 'LaunchRequest', requestId: 'r', timestamp: 't', locale: 'en-US' };
const APOLOGY = /Sorry/;

function memoryStore(initial?: GameState) {
  const saves = new Map<string, GameState>(initial ? [['user-1', initial]] : []);
  const store: GameStore = {
    load: vi.fn(async (id) => saves.get(id) ?? null),
    save: vi.fn(async (id, state) => {
      saves.set(id, state);
    }),
    setAside: vi.fn(async () => {}),
  };
  return { saves, store };
}

const build = (store: GameStore, skillId?: string) =>
  createHandler({ store, rng: seededRng(1), audioBaseUrl: 'https://audio.example.com', skillId });

const speech = ({ response }: ResponseEnvelope) =>
  response.outputSpeech?.type === 'SSML' ? response.outputSpeech.ssml : '';

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

test('a session can end and resume', async () => {
  const { saves, store } = memoryStore();
  const handler = build(store);
  const say = (request: Request) => handler(envelope(request), {});
  const name = (value: string) => intent('NameIntent', { name: 'Name', value, confirmationStatus: 'NONE' });
  const boy = intent('SexIntent', slot('Gender', 'boy', 'boy'));
  const yes = intent('AMAZON.YesIntent');

  const script = [LAUNCH, boy, name('red'), name('blue'), boy, yes, yes];
  for (const request of script) await say(request);
  await say(intent('ChoosePokemonIntent', slot('Pokemon', 'bulbasaur', 'BULBASAUR')));
  await say(yes);
  const battle = saves.get('user-1')?.scene;
  expect(battle?.kind).toBe('battle');

  const stopped = await say(intent('AMAZON.StopIntent'));
  expect(stopped.response.shouldEndSession).toBe(true);

  // A new handler, as if Lambda had started afresh.
  const later = build(store);
  expect(speech(await later(envelope(LAUNCH), {}))).toContain('Welcome back, Red!');
  const resumed = await later(envelope(yes), {});
  expect(speech(resumed)).toContain("Say let's fight");
  expect(saves.get('user-1')?.scene).toEqual(battle);
});

test('a reply keeps listening and reprompts', async () => {
  const { response } = await build(memoryStore().store)(envelope(LAUNCH), {});
  expect(response.shouldEndSession).toBe(false);
  expect(response.reprompt?.outputSpeech).toMatchObject({ type: 'SSML' });
});

test('the handler takes two arguments, as Node 24 on Lambda requires', () => {
  expect(build(memoryStore().store).length).toBeLessThanOrEqual(2);
});

test('a load failure apologises and does not save', async () => {
  const { store } = memoryStore();
  store.load = async () => {
    throw new Error('no table');
  };
  const result = await build(store)(envelope(LAUNCH), {});
  expect(speech(result)).toMatch(APOLOGY);
  expect(store.save).not.toHaveBeenCalled();
});

test('a save failure apologises rather than reporting lost progress', async () => {
  const { store } = memoryStore(adventure());
  store.save = async () => {
    throw new Error('no table');
  };
  const move = intent('ChooseLocationIntent', slot('Location', 'viridian', 'VIRIDIAN_CITY'));
  const result = await build(store)(envelope(move), {});
  expect(speech(result)).toMatch(APOLOGY);
  expect(speech(result)).not.toContain('made it safely');
});

test('errors are logged with the request id and no player names', async () => {
  const { store } = memoryStore(adventure({ player: { name: 'Persephone', gender: 'girl' } }));
  store.save = async () => {
    throw new Error('no table');
  };
  await build(store)(envelope(intent('TrainIntent')), {});
  const output = JSON.stringify(logged.mock.calls);
  expect(output).toContain('amzn1.echo-api.request.test');
  expect(output).toContain('no table');
  expect(output).not.toContain('Persephone');
});

test('responses carry no game state in session attributes', async () => {
  const result = await build(memoryStore(adventure()).store)(envelope(LAUNCH), {});
  expect(result.sessionAttributes ?? {}).toEqual({});
});

test('SessionEndedRequest returns no speech and changes nothing', async () => {
  const { store } = memoryStore(adventure());
  const ended: SessionEndedRequest = {
    type: 'SessionEndedRequest',
    requestId: 'r',
    timestamp: 't',
    locale: 'en-US',
    reason: 'USER_INITIATED',
  };
  const { response } = await build(store)(envelope(ended), {});
  expect(response.outputSpeech).toBeUndefined();
  expect(store.save).not.toHaveBeenCalled();
});

test('a request for another skill id is rejected', async () => {
  const { store } = memoryStore();
  await expect(build(store, 'skill-1')(envelope(LAUNCH, 'someone-elses-skill'), {})).rejects.toThrow('verification');
  expect(store.load).not.toHaveBeenCalled();
});

const yesInNewSession = envelope(intent('AMAZON.YesIntent'), 'skill-1', true);

test('a yes in a new session cannot confirm a reset asked for in an earlier one', async () => {
  const saved = adventure({ money: 50 });
  const { saves, store } = memoryStore({ ...saved, scene: { kind: 'confirmReset', next: saved.scene } });
  await build(store)(yesInNewSession, {});
  expect(saves.get('user-1')).toEqual(saved);
});

test('a yes in a new session cannot confirm a purchase from an earlier one', async () => {
  const saved = adventure({ money: 500, scene: { kind: 'mart', item: 'POTION', quantity: 2 } });
  const { saves, store } = memoryStore(saved);
  const reply = await build(store)(yesInNewSession, {});
  expect(saves.get('user-1')).toEqual(saved);
  expect(speech(reply)).toContain('2 potions will cost you 400');
});

test('opening the skill with a command does it straight away', async () => {
  const { saves, store } = memoryStore(adventure());
  const go = intent('ChooseLocationIntent', slot('Location', 'viridian', 'VIRIDIAN_CITY'));
  await build(store)(envelope(go, 'skill-1', true), {});
  expect(saves.get('user-1')).toMatchObject({ location: 'VIRIDIAN_CITY', scene: { kind: 'travel' } });
});

test('other Alexa messages are not turns: nothing is said, loaded or saved', async () => {
  const { store } = memoryStore(adventure());
  const problem = { type: 'System.ExceptionEncountered', requestId: 'r', timestamp: 't', locale: 'en-US' };
  const { response } = await build(store)(envelope(problem as unknown as Request), {});
  expect(response.outputSpeech).toBeUndefined();
  expect(store.load).not.toHaveBeenCalled();
  expect(store.save).not.toHaveBeenCalled();
});

describe('with an unreadable save', () => {
  function unreadable() {
    const { store } = memoryStore();
    store.load = async () => {
      throw new UnreadableSaveError();
    };
    return store;
  }
  /** The next request in the same session, carrying what the last response asked Alexa to remember. */
  const next = (request: Request, last: ResponseEnvelope) => {
    const result = envelope(request);
    if (result.session) result.session.attributes = last.sessionAttributes ?? {};
    return result;
  };
  const yes = intent('AMAZON.YesIntent');

  test('it offers a new game and changes nothing yet', async () => {
    const store = unreadable();
    const offer = await build(store)(envelope(LAUNCH, 'skill-1', true), {});
    expect(speech(offer)).toContain("can't read your saved game");
    expect(offer.response.shouldEndSession).toBe(false);
    expect(store.setAside).not.toHaveBeenCalled();
    expect(store.save).not.toHaveBeenCalled();
  });

  test('yes sets the old save aside before starting afresh', async () => {
    const store = unreadable();
    const handler = build(store);
    const started = await handler(next(yes, await handler(envelope(LAUNCH), {})), {});
    expect(speech(started)).toContain('Welcome to the world of Pokémon!');
    expect(started.sessionAttributes).toEqual({});
    const [aside] = vi.mocked(store.setAside).mock.invocationCallOrder;
    const [saved] = vi.mocked(store.save).mock.invocationCallOrder;
    expect(aside).toBeLessThan(saved ?? 0);
  });

  test('if the copy fails, the old save is not replaced', async () => {
    const store = unreadable();
    store.setAside = async () => {
      throw new Error('no table');
    };
    const handler = build(store);
    const result = await handler(next(yes, await handler(envelope(LAUNCH), {})), {});
    expect(speech(result)).toMatch(APOLOGY);
    expect(store.save).not.toHaveBeenCalled();
  });

  test('a yes that was not an answer to the offer changes nothing', async () => {
    const store = unreadable();
    await build(store)(envelope(yes, 'skill-1', true), {});
    expect(store.setAside).not.toHaveBeenCalled();
    expect(store.save).not.toHaveBeenCalled();
  });

  test('no leaves the save alone and closes', async () => {
    const store = unreadable();
    const handler = build(store);
    const { response } = await handler(next(intent('AMAZON.NoIntent'), await handler(envelope(LAUNCH), {})), {});
    expect(response.shouldEndSession).toBe(true);
    expect(store.save).not.toHaveBeenCalled();
  });
});
