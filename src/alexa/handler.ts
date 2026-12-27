import { type ErrorHandler, type RequestHandler, SkillBuilders } from 'ask-sdk-core';
import type { RequestEnvelope, ResponseEnvelope } from 'ask-sdk-model';
import type { Rng } from '../engine/rng';
import { newGame, step } from '../engine/step';
import type { GameState } from '../engine/types';
import { toInput } from './input';
import { render } from './render';
import { type GameStore, UnreadableSaveError } from './store';

interface Dependencies {
  store: GameStore;
  rng: Rng;
  audioBaseUrl: string;
  /** When given, requests for any other skill are refused. */
  skillId?: string;
}

const APOLOGY = 'Sorry, something went wrong. Your last saved game is safe. Please open Route One again.';

const OFFER_NEW_GAME =
  "I can't read your saved game. Would you like to start a new one? I'll keep a copy of the old one.";
const LEFT_ALONE = "Okay, I've left your saved game alone. Goodbye!";
/** Session attribute: the last thing said was the offer to replace an unreadable save. */
const OFFERED = 'offeredNewGame';

/** Messages from Alexa that aren't something the player said. They can't be answered with speech. */
const notATurn: RequestHandler = {
  canHandle: ({ requestEnvelope: { request } }) => request.type !== 'LaunchRequest' && request.type !== 'IntentRequest',
  handle({ requestEnvelope: { request }, responseBuilder }) {
    // Alexa reports problems with our previous response, such as bad SSML, only here.
    if ('error' in request && request.error) {
      console.error('Alexa reported a problem', { requestId: request.requestId, error: request.error });
    }
    return responseBuilder.getResponse();
  },
};

const playTurn = ({ store, rng, audioBaseUrl }: Dependencies): RequestHandler => ({
  canHandle: () => true,
  async handle({ requestEnvelope, responseBuilder, attributesManager }) {
    const { userId } = requestEnvelope.context.System.user;
    let input = toInput(requestEnvelope.request);
    let saved: GameState | null = null;
    try {
      saved = await store.load(userId);
    } catch (error) {
      if (!(error instanceof UnreadableSaveError)) throw error;
      const offered = !requestEnvelope.session?.new && attributesManager.getSessionAttributes()[OFFERED] === true;
      attributesManager.setSessionAttributes({});
      if (input.type === 'stop' || (offered && input.type === 'no')) {
        return responseBuilder.speak(LEFT_ALONE).withShouldEndSession(true).getResponse();
      }
      if (!offered || input.type !== 'yes') {
        console.error('Unreadable save', { requestId: requestEnvelope.request.requestId });
        attributesManager.setSessionAttributes({ [OFFERED]: true });
        return responseBuilder.speak(OFFER_NEW_GAME).reprompt(OFFER_NEW_GAME).getResponse();
      }
      await store.setAside(userId);
      input = { type: 'launch' };
    }
    let before = saved ?? newGame(rng);
    // A session can open with a command instead of a launch. Resume first, so that a "yes" can't
    // answer a question from last time, such as whether to erase the game.
    if (requestEnvelope.session?.new && input.type !== 'launch') before = step(before, { type: 'launch' }, rng).state;
    const { state, reply } = step(before, input, rng);
    // Save before speaking, so the player never hears about progress that was lost.
    await store.save(userId, state);

    responseBuilder.speak(render(reply.lines, audioBaseUrl)).withShouldEndSession(reply.end);
    if (!reply.end) responseBuilder.reprompt(render(reply.reprompt, audioBaseUrl));
    return responseBuilder.getResponse();
  },
});

const apologise: ErrorHandler = {
  canHandle: () => true,
  handle({ requestEnvelope, responseBuilder }, error) {
    console.error('Turn failed', {
      requestId: requestEnvelope.request.requestId,
      name: error.name,
      message: error.message,
      stack: error.stack,
    });
    return responseBuilder.speak(APOLOGY).withShouldEndSession(true).getResponse();
  },
};

/** Builds the skill. Lambda's Node 24 runtime refuses the callback handler that the SDK's own `lambda()` makes. */
export function createHandler(
  dependencies: Dependencies,
): (event: RequestEnvelope, context: unknown) => Promise<ResponseEnvelope> {
  const builder = SkillBuilders.custom()
    .addRequestHandlers(notATurn, playTurn(dependencies))
    .addErrorHandlers(apologise);
  if (dependencies.skillId) builder.withSkillId(dependencies.skillId);
  const skill = builder.create();
  return (event, context) => skill.invoke(event, context);
}
