import { type Exit, LOCATIONS } from '../data/locations';
import { SPECIAL_TRAINERS } from '../data/special-trainers';
import { narrate } from '../reply';
import type { GameState, Line, SpecialTrainerId, StepResult } from '../types';
import { speak } from './challenge';
import { sayThenPrompt } from './meta';

/** Forgets where the player was going, for when they turn back. */
export function turnBack({ heading: _, ...state }: GameState): GameState {
  return { ...state, scene: { kind: 'travel' } };
}

/** Someone steps up and waits to hear whether the player will battle. */
function meet(state: GameState, id: SpecialTrainerId, lines: Line[]): StepResult {
  const { name, greeting, challenge } = SPECIAL_TRAINERS[id];
  return sayThenPrompt(
    { ...state, scene: { kind: 'challenge', id } },
    ...lines,
    ...(name ? [narrate(`You are stopped by ${name}!`)] : [{ sound: 'rivalBattle' } as const]),
    speak(state, id, greeting ?? challenge),
  );
}

/** Walks a road until something is in the way, or to its end. */
export function setOff(state: GameState, exit: Exit, lines: Line[] = []): StepResult {
  const waiting = (id: SpecialTrainerId) => !state.beaten.includes(id);
  const heading: GameState = { ...state, heading: exit.direction };
  const guard = exit.guards?.find(waiting);
  if (guard) return meet(heading, guard, lines);
  if (exit.fossils && !state.fossil) return sayThenPrompt({ ...heading, scene: { kind: 'fossil' } }, ...lines);

  const arrived: GameState = { ...turnBack(state), location: exit.to };
  const { name, greeter } = LOCATIONS[exit.to];
  const safely = [...lines, narrate(`You made it safely to ${name}.`)];
  return greeter && waiting(greeter) ? meet(arrived, greeter, safely) : sayThenPrompt(arrived, ...safely);
}
