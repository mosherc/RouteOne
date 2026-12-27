import type { GameState, Line, Reply, StepResult, Voice } from './types';

const speaker =
  (voice: Voice) =>
  (say: string): Line => ({ say, voice });

export const narrate = speaker('narrator');
export const mom = speaker('mom');
export const nurse = speaker('nurse');
export const clerk = speaker('mart');
export const oak = (state: GameState, say: string) => speaker({ as: 'oak', name: state.oakVoice })(say);
export const rival = (state: GameState, say: string) => speaker({ as: 'rival', gender: state.rival.gender })(say);
export const player = (state: GameState, say: string) => speaker({ as: 'player', gender: state.player.gender })(say);
export const PAUSE: Line = { pause: true };

/** Answers and keeps listening. */
export function ask(state: GameState, lines: Line[], reprompt: Line[] = lines): StepResult {
  return { state, reply: { lines, reprompt, end: false } satisfies Reply };
}

/** "a, b, or c" */
export function list(items: readonly string[], joiner: 'and' | 'or'): string {
  if (items.length < 2) return items.join('');
  if (items.length === 2) return items.join(` ${joiner} `);
  return `${items.slice(0, -1).join(', ')}, ${joiner} ${items.at(-1)}`;
}

export const count = (amount: number, name: string): string => `${amount} ${name}${amount === 1 ? '' : 's'}`;
