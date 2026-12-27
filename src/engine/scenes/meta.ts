import {
  BOY_OR_GIRL,
  GOODBYE,
  HELP_GENDER,
  HELP_NAME,
  HELP_STARTER,
  NOT_UNDERSTOOD,
  UNKNOWN_STARTER,
  WELCOME,
} from '../data/dialogue';
import { LOCATIONS } from '../data/locations';
import { ask, narrate, oak } from '../reply';
import type { Rng } from '../rng';
import { maxHp, nameOf, type Pokemon } from '../rules/pokemon';
import type { GameInput, GameState, Line, Scene, SceneHandler, StepResult } from '../types';
import { prompt } from './prompt';

export function newGame(rng: Rng): GameState {
  return {
    version: 2,
    scene: { kind: 'askGender' },
    player: { name: '', gender: 'boy' },
    rival: { name: '', gender: 'boy' },
    oakVoice: rng.next() < 0.25 ? 'Takumi' : 'Matthew',
    money: 0,
    bag: {},
    party: [],
    box: [],
    location: 'PALLET_TOWN',
    lastCity: 'PALLET_TOWN',
    badges: [],
    beaten: [],
    rivalStarter: null,
  };
}

export function beginNewGame(rng: Rng): StepResult {
  const state = newGame(rng);
  return ask(state, [oak(state, WELCOME)], prompt(state));
}

/** Says something, then repeats what the scene is waiting for. */
export const sayThenPrompt = (state: GameState, ...lines: Line[]): StepResult =>
  ask(state, [...lines, ...prompt(state)], prompt(state));

export function notUnderstood(state: GameState): StepResult {
  if (state.scene.kind === 'askGender') return ask(state, [oak(state, BOY_OR_GIRL)]);
  if (state.scene.kind === 'chooseStarter') return ask(state, [oak(state, UNKNOWN_STARTER)]);
  return sayThenPrompt(state, narrate(NOT_UNDERSTOOD));
}

/** Ends the short question between battles, so that the ways out are told again. */
export const stopTraining = (state: GameState): GameState =>
  state.scene.kind === 'travel' ? { ...state, scene: { kind: 'travel' } } : state;

function help(state: GameState): StepResult {
  switch (state.scene.kind) {
    case 'askGender':
    case 'askRivalGender':
      return ask(state, [oak(state, state.scene.kind === 'askGender' ? HELP_GENDER : BOY_OR_GIRL)]);
    case 'askName':
    case 'askRivalName':
      return ask(state, [narrate(HELP_NAME)]);
    case 'chooseStarter':
      return ask(state, [narrate(HELP_STARTER)]);
    default: {
      const next = stopTraining(state);
      return ask(next, prompt(next));
    }
  }
}

const youAreAt = ({ location }: GameState) => narrate(`You are at ${LOCATIONS[location].name}.`);

const describe = (owner: string, p: Pokemon) =>
  narrate(`${owner} ${nameOf(p)} is level ${p.level} and has ${p.hp} out of ${maxHp(p)} H P.`);

function checkPokemon(state: GameState): StepResult {
  const { party, scene } = state;
  if (party.length === 0) return sayThenPrompt(state, narrate("You don't have any Pokemon yet!"));
  const lines = party.map((p) => describe('Your', p));
  if (scene.kind === 'battle') {
    const owner = scene.battle.kind === 'wild' ? 'Wild' : `${scene.battle.opponentName}'s`;
    lines.push(...scene.battle.foe.party.map((p) => describe(owner, p)));
  }
  return sayThenPrompt(state, ...lines);
}

/** Inputs that mean the same thing wherever the player is. Null for everything else. */
export function anywhere(state: GameState, input: GameInput): StepResult | null {
  switch (input.type) {
    case 'stop':
      return { state, reply: { lines: [narrate(GOODBYE)], reprompt: [], end: true } };
    case 'help':
      return help(state);
    case 'checkPokemon':
      return checkPokemon(state);
    case 'whereAmI':
      return state.party.length > 0 ? sayThenPrompt(stopTraining(state), youAreAt(state)) : null;
    case 'bicycle':
      return ask(
        state,
        [narrate("Oak's words echoed..."), oak(state, "There's a time and place for everything, but not now.")],
        prompt(state),
      );
    case 'unknown':
      return notUnderstood(state);
    default:
      return null;
  }
}

const hasSave = (state: GameState) => state.player.name !== '';

/** The scene being played, looking past any question about resuming or resetting it. */
const played = ({ scene }: GameState): Scene =>
  scene.kind === 'resume' || scene.kind === 'confirmReset' ? scene.next : scene;

export function launch(state: GameState, rng: Rng): StepResult {
  if (!hasSave(state)) return beginNewGame(rng);
  const next: GameState = { ...state, scene: { kind: 'resume', next: played(state) } };
  return sayThenPrompt(next, narrate(`Welcome back, ${state.player.name}!`));
}

export function startOver(state: GameState, rng: Rng): StepResult {
  if (!hasSave(state)) return beginNewGame(rng);
  const next: GameState = { ...state, scene: { kind: 'confirmReset', next: played(state) } };
  return ask(next, prompt(next));
}

const returnTo = (state: GameState, scene: Scene): StepResult => {
  const next: GameState = { ...state, scene };
  return ask(next, prompt(next));
};

/** Where the player left off. */
function whereabouts(state: GameState, scene: Scene): Line[] {
  const [mine] = state.party;
  if (!mine || scene.kind === 'blackout') return [];
  const current = scene.kind === 'bag' ? scene.from : scene;
  if (current.kind !== 'battle') return [youAreAt(state)];
  const { battle } = current;
  const [foe] = battle.foe.party;
  if (!foe) return [];
  const owner = battle.kind === 'wild' ? 'a wild' : `${battle.opponentName}'s`;
  return [narrate(`Your ${nameOf(mine)} is battling ${owner} level ${foe.level} ${nameOf(foe)}.`)];
}

export const resume: SceneHandler<'resume'> = (state, scene, input, rng) => {
  if (input.type === 'yes') {
    return sayThenPrompt(stopTraining({ ...state, scene: scene.next }), ...whereabouts(state, scene.next));
  }
  return input.type === 'no' ? startOver(state, rng) : null;
};

export const confirmReset: SceneHandler<'confirmReset'> = (state, scene, input, rng) => {
  if (input.type === 'yes') return beginNewGame(rng);
  return input.type === 'no' || input.type === 'goBack' ? returnTo(state, scene.next) : null;
};
