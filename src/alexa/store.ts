import { type DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { GameState } from '../engine/types';

export interface GameStore {
  load(userId: string): Promise<GameState | null>;
  save(userId: string, state: GameState): Promise<void>;
}

const isGameState = (value: unknown): value is GameState =>
  typeof value === 'object' && value !== null && 'version' in value && value.version === 1;

/** Keeps each player's game as one item. The client must drop undefined values when marshalling. */
export function dynamoStore(client: DynamoDBDocumentClient, table: string): GameStore {
  return {
    async load(userId) {
      const { Item } = await client.send(new GetCommand({ TableName: table, Key: { userId }, ConsistentRead: true }));
      if (!Item) return null;
      // Never treat a save we can't read as a new game: the next save would overwrite it.
      if (!isGameState(Item.state)) throw new Error('The saved game is unreadable');
      return Item.state;
    },
    async save(userId, state) {
      await client.send(
        new PutCommand({ TableName: table, Item: { userId, state, updatedAt: new Date().toISOString() } }),
      );
    },
  };
}
