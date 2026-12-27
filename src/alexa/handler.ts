import { type ErrorHandler, type RequestHandler, SkillBuilders } from 'ask-sdk-core';
import type { RequestEnvelope, ResponseEnvelope } from 'ask-sdk-model';
import type { Rng } from '../engine/rng';
import { newGame, step } from '../engine/step';
import { toInput } from './input';
import { render } from './render';
import type { GameStore } from './store';

interface Dependencies {
  store: GameStore;
  rng: Rng;
  audioBaseUrl: string;
  /** When given, requests for any other skill are refused. */
  skillId?: string;
}

const APOLOGY = 'Sorry, something went wrong. Your last saved game is safe. Please open Route One again.';

const sessionEnded: RequestHandler = {
  canHandle: ({ requestEnvelope }) => requestEnvelope.request.type === 'SessionEndedRequest',
  handle({ requestEnvelope: { request }, responseBuilder }) {
    // Alexa reports problems with our previous response, such as bad SSML, only here.
    if (request.type === 'SessionEndedRequest' && request.error) {
      console.error('Alexa ended the session', { requestId: request.requestId, error: request.error });
    }
    return responseBuilder.getResponse();
  },
};

const playTurn = ({ store, rng, audioBaseUrl }: Dependencies): RequestHandler => ({
  canHandle: () => true,
  async handle({ requestEnvelope, responseBuilder }) {
    const { userId } = requestEnvelope.context.System.user;
    const saved = await store.load(userId);
    const input = toInput(requestEnvelope.request);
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
    .addRequestHandlers(sessionEnded, playTurn(dependencies))
    .addErrorHandlers(apologise);
  if (dependencies.skillId) builder.withSkillId(dependencies.skillId);
  const skill = builder.create();
  return (event, context) => skill.invoke(event, context);
}
