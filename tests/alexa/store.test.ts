import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { expect, test } from 'vitest';
import { dynamoStore } from '../../src/alexa/store';
import { everyScene } from '../engine/helpers';

/** A real document client whose requests are answered from a map instead of the network. */
function fakeTable(items = new Map<string, Record<string, unknown>>()) {
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' }));
  const sent: unknown[] = [];
  client.send = (async (command: unknown) => {
    sent.push(command);
    if (command instanceof GetCommand) return { Item: items.get(command.input.Key?.userId) };
    if (command instanceof PutCommand) {
      const item = command.input.Item ?? {};
      items.set(item.userId, JSON.parse(JSON.stringify(item)));
      return {};
    }
    throw new Error('Unexpected command');
  }) as typeof client.send;
  return { items, sent, store: dynamoStore(client, 'saves') };
}

test('a new player has no save', async () => {
  expect(await fakeTable().store.load('someone')).toBeNull();
});

test('every scene survives saving and loading', async () => {
  const { store } = fakeTable();
  for (const state of everyScene()) {
    await store.save('user-1', state);
    expect(await store.load('user-1')).toEqual(state);
  }
});

test('reads are consistent, so a quick second turn sees the first', async () => {
  const { store, sent } = fakeTable();
  await store.load('user-1');
  expect((sent[0] as GetCommand).input).toMatchObject({ TableName: 'saves', ConsistentRead: true });
});

test.each([[{ userId: 'user-1', state: { version: 2 } }], [{ userId: 'user-1' }], [{ userId: 'user-1', state: 'x' }]])(
  'an unreadable save is an error, not a new game: %j',
  async (item) => {
    const { store } = fakeTable(new Map([['user-1', item]]));
    await expect(store.load('user-1')).rejects.toThrow('unreadable');
  },
);
