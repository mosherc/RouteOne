import { type DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { GameState } from '../engine/types';

export interface GameStore {
  load(userId: string): Promise<GameState | null>;
  save(userId: string, state: GameState): Promise<void>;
  /** Copies a player's save, whatever it holds, to a key of its own so that it can be replaced safely. */
  setAside(userId: string): Promise<void>;
}

export class UnreadableSaveError extends Error {
  override name = 'UnreadableSaveError';
  override message = 'The saved game is unreadable';
}

const isGameState = (value: unknown): value is GameState =>
  typeof value === 'object' && value !== null && 'version' in value && value.version === 1;

/** Keeps each player's game as one item. The client must drop undefined values when marshalling. */
export function dynamoStore(client: DynamoDBDocumentClient, table: string): GameStore {
  const read = async (userId: string) => {
    const { Item } = await client.send(new GetCommand({ TableName: table, Key: { userId }, ConsistentRead: true }));
    return Item;
  };
  return {
    async load(userId) {
      const Item = await read(userId);
      if (!Item) return null;
      // Never treat a save we can't read as a new game: the next save would overwrite it.
      if (!isGameState(Item.state)) throw new UnreadableSaveError();
      return Item.state;
    },
    async setAside(userId) {
      const item = await read(userId);
      if (!item) return;
      const copy = { ...item, userId: `${userId}#unreadable-${new Date().toISOString()}` };
      await client.send(new PutCommand({ TableName: table, Item: copy }));
    },
    async save(userId, state) {
      await client.send(
        new PutCommand({ TableName: table, Item: { userId, state, updatedAt: new Date().toISOString() } }),
      );
    },
  };
}
