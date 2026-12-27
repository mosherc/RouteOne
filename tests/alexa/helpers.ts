import type { IntentRequest, RequestEnvelope, Slot } from 'ask-sdk-model';
import model from '../../skill-package/interactionModels/custom/en-US.json';

export const { intents, types } = model.interactionModel.languageModel;

/** A slot as Alexa sends it. Without an id, the spoken value was not recognised. */
export function slot(name: string, value: string, id?: string): Slot {
  return {
    name,
    value,
    confirmationStatus: 'NONE',
    resolutions: {
      resolutionsPerAuthority: [
        {
          authority: `amzn1.er-authority.echo-sdk.test.${name}`,
          status: { code: id ? 'ER_SUCCESS_MATCH' : 'ER_SUCCESS_NO_MATCH' },
          values: id ? [{ value: { name: value, id } }] : [],
        },
      ],
    },
  };
}

export function intent(name: string, ...slots: Slot[]): IntentRequest {
  return {
    type: 'IntentRequest',
    requestId: 'amzn1.echo-api.request.test',
    timestamp: '2027-01-01T00:00:00Z',
    locale: 'en-US',
    dialogState: 'COMPLETED',
    intent: { name, confirmationStatus: 'NONE', slots: Object.fromEntries(slots.map((s) => [s.name, s])) },
  };
}

export function envelope(request: RequestEnvelope['request'], skillId = 'skill-1', isNew = false): RequestEnvelope {
  const application = { applicationId: skillId };
  const user = { userId: 'user-1' };
  return {
    version: '1.0',
    session: { new: isNew, sessionId: 'session-1', user, application, attributes: {} },
    context: { System: { application, user, apiEndpoint: 'https://api.amazonalexa.com', apiAccessToken: 'x' } },
    request,
  };
}
