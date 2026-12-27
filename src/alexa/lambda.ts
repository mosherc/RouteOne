import { randomInt } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { seededRng } from '../engine/rng';
import { createHandler } from './handler';
import { dynamoStore } from './store';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// Alexa gives up after 8 seconds, so fail fast enough to apologise.
const client = new DynamoDBClient({
  maxAttempts: 2,
  requestHandler: { connectionTimeout: 1000, requestTimeout: 1500, throwOnRequestTimeout: true },
});

/** The Lambda entry point. */
export const handler = createHandler({
  store: dynamoStore(
    DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } }),
    required('TABLE_NAME'),
  ),
  rng: seededRng(randomInt(2 ** 32)),
  audioBaseUrl: required('AUDIO_BASE_URL'),
  skillId: required('ALEXA_SKILL_ID'),
});
