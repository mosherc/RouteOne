import type { FossilId, ItemId } from './data/items';
import type { Direction, LocationId } from './data/locations';
import type { MoveId } from './data/moves';
import type { SpeciesId } from './data/species';
import type { VoiceName } from './data/trainers';
import type { Rng } from './rng';
import type { Battle } from './rules/battle';
import type { Pokemon } from './rules/pokemon';

export type BadgeId = 'BOULDER' | 'CASCADE';
export type SpecialTrainerId =
  | 'RIVAL_22'
  | 'LIAM'
  | 'BROCK'
  | 'MOON_ROCKET'
  | 'MIGUEL'
  | 'RIVAL_CERULEAN'
  | 'CALE'
  | 'ALI'
  | 'TIMMY'
  | 'RELI'
  | 'ETHAN'
  | 'BRIDGE_ROCKET'
  | 'DIANA'
  | 'LUIS'
  | 'MISTY';

export type Gender = 'boy' | 'girl';

export type Voice =
  | 'narrator'
  | 'mom'
  | 'nurse'
  | 'mart'
  | { as: 'oak'; name: GameState['oakVoice'] }
  | { as: 'player' | 'rival'; gender: Gender }
  | { trainer: VoiceName };
export type Sound = 'heal' | 'caught' | 'rivalBattle' | 'ballShake';
export type Line = { say: string; voice: Voice } | { sound: Sound } | { pause: true };

export interface Reply {
  lines: Line[];
  reprompt: Line[];
  /** True when the session is over. */
  end: boolean;
}

export type Scene =
  | { kind: 'askGender' }
  | { kind: 'askName' }
  | { kind: 'askRivalName' }
  | { kind: 'askRivalGender' }
  | { kind: 'story'; beat: 0 | 1 }
  | { kind: 'chooseStarter'; choice?: SpeciesId }
  /** `training` keeps the question short between battles. */
  | { kind: 'travel'; training?: true }
  /** A named trainer is waiting to hear whether the player will battle. */
  | { kind: 'challenge'; id: SpecialTrainerId }
  | { kind: 'fossil' }
  | { kind: 'center' }
  | { kind: 'battle'; battle: Battle; menu: 'main' | 'moves' | 'switch' | 'mustSwitch' }
  /** `asked` is what a name on its own is for, after asking which Pokémon. */
  | { kind: 'box'; page: number; asked?: 'withdraw' | 'deposit' }
  | { kind: 'mart'; item?: ItemId; quantity?: number }
  | { kind: 'bag'; from: Scene }
  /** `index` is the place in the party of the Pokémon being asked about. */
  | { kind: 'learnMove'; index: number; move: MoveId }
  | { kind: 'evolve'; index: number }
  | { kind: 'blackout'; free: boolean }
  | { kind: 'resume'; next: Scene }
  | { kind: 'confirmReset'; next: Scene };

export type SceneOf<K extends Scene['kind']> = Extract<Scene, { kind: K }>;

export interface GameState {
  version: 3;
  scene: Scene;
  player: { name: string; gender: Gender };
  rival: { name: string; gender: Gender };
  oakVoice: 'Matthew' | 'Takumi';
  money: number;
  bag: Partial<Record<ItemId, number>>;
  /** The first Pokémon is the active one. */
  party: Pokemon[];
  /** Pokémon caught while the party was full. */
  box: Pokemon[];
  location: LocationId;
  lastCity: LocationId;
  /** Which way the player goes on, once whatever is in the way is dealt with. */
  heading?: Direction;
  badges: BadgeId[];
  /** Named trainers who only battle until they are beaten. */
  beaten: SpecialTrainerId[];
  /** Null when an old save doesn't tell. */
  rivalStarter: SpeciesId | null;
  /** The one taken from Mt. Moon. */
  fossil?: FossilId;
}

export type GameInput =
  | {
      type:
        | 'launch'
        | 'yes'
        | 'no'
        | 'help'
        | 'stop'
        | 'startOver'
        | 'skip'
        | 'fight'
        | 'openBag'
        | 'run'
        | 'goBack'
        | 'train'
        | 'leave'
        | 'visitCenter'
        | 'visitMart'
        | 'heal'
        | 'askMoney'
        | 'askStock'
        | 'checkPokemon'
        | 'gym'
        | 'whereAmI'
        | 'openBox'
        | 'next'
        | 'bicycle'
        | 'unknown';
    }
  | { type: 'gender'; value?: Gender }
  | { type: 'name'; value?: string }
  | { type: 'pokemon' | 'switch' | 'withdraw' | 'deposit'; species?: SpeciesId }
  | { type: 'move'; move?: MoveId }
  /** A null species means a name was said but not recognised. */
  | { type: 'useItem'; item?: ItemId; species?: SpeciesId | null }
  | { type: 'goTo'; location?: LocationId; direction?: Direction }
  | { type: 'fossil'; fossil?: FossilId }
  | { type: 'buy'; item?: ItemId; quantity?: number }
  | { type: 'quantity'; value?: number };

export interface StepResult {
  state: GameState;
  reply: Reply;
}

/** Handles input for one kind of scene. Null means the input makes no sense there. */
export type SceneHandler<K extends Scene['kind']> = (
  state: GameState,
  scene: SceneOf<K>,
  input: GameInput,
  rng: Rng,
) => StepResult | null;
