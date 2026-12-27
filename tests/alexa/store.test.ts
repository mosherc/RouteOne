import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { expect, test } from 'vitest';
import { dynamoStore, UnreadableSaveError } from '../../src/alexa/store';
import { adventure, everyScene } from '../engine/helpers';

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

test.each([[{ userId: 'user-1', state: { version: 99 } }], [{ userId: 'user-1' }], [{ userId: 'user-1', state: 'x' }]])(
  'an unreadable save is an error, not a new game: %j',
  async (item) => {
    const { store } = fakeTable(new Map([['user-1', item]]));
    await expect(store.load('user-1')).rejects.toThrow(UnreadableSaveError);
  },
);

test('setting a save aside copies it unchanged under another key', async () => {
  const item = { userId: 'user-1', state: { version: 2, party: ['?'] } };
  const { store, items } = fakeTable(new Map([['user-1', item]]));
  await store.setAside('user-1');
  const copies = [...items].filter(([key]) => key !== 'user-1');
  expect(copies).toHaveLength(1);
  expect(copies[0]?.[0]).toMatch(/^user-1#unreadable-/);
  expect(copies[0]?.[1]).toMatchObject({ state: item.state });
  expect(items.get('user-1')).toEqual(item);
});

test('a version 1 save is loaded as a current one', async () => {
  const { badges: _, beaten: __, rivalStarter: ___, ...old } = adventure();
  const { store } = fakeTable(new Map([['user-1', { userId: 'user-1', state: { ...old, version: 1 } }]]));
  expect(await store.load('user-1')).toEqual(adventure({ rivalStarter: 'CHARMANDER' }));
});
