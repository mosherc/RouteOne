import { MOVES, type MoveId, type StageStat } from '../data/moves';
import { effectiveness, SPECIES } from '../data/species';
import type { VoiceName } from '../data/trainers';
import type { Rng } from '../rng';
import { maxHp, type Pokemon, type StatusKind, stat } from './pokemon';

export type Stages = Record<StageStat, number>;
export type SideId = 'mine' | 'foe';

export interface Side {
  /** The first Pokémon is the active one. */
  party: Pokemon[];
  stages: Stages;
  seeded: boolean;
}

export interface Battle {
  kind: 'rival' | 'trainer' | 'wild';
  opponentName: string;
  voice?: VoiceName;
  foe: Side;
  mine: Omit<Side, 'party'>;
}

export type BattleEvent =
  | { type: 'used'; by: SideId; move: MoveId }
  | { type: 'missed' | 'failed'; by: SideId }
  | { type: 'damage'; to: SideId; amount: number; critical: boolean; effectiveness: number; hpLeft: number }
  /** A change of 0 means the stat was already at its limit. */
  | { type: 'stage'; on: SideId; stat: StageStat; change: number }
  | { type: 'status'; on: SideId; status: StatusKind | 'SEED' }
  | { type: 'asleep' | 'woke'; who: SideId }
  | { type: 'residual'; on: SideId; cause: 'POISON' | 'SEED'; amount: number }
  | { type: 'fainted'; who: SideId };

const MAX_STAGE = 6;
const CRITICAL_CHANCE = 0.0625;
/** Multipliers for stages -6 to +6. */
const STAGE_MULTIPLIERS = [0.33, 0.36, 0.43, 0.5, 0.6, 0.75, 1, 1.33, 1.66, 2, 2.33, 2.66, 3];
const STAGE_STATS: readonly StageStat[] = ['atk', 'def', 'spatk', 'spdef', 'speed', 'acc', 'evasion'];

const stageMultiplier = (stage: number) => STAGE_MULTIPLIERS[stage + MAX_STAGE] ?? 1;

export const other = (side: SideId): SideId => (side === 'mine' ? 'foe' : 'mine');

/** The state a Pokémon has when it enters battle. */
export function freshSide(): Omit<Side, 'party'> {
  return { stages: { atk: 0, def: 0, spatk: 0, spdef: 0, speed: 0, acc: 0, evasion: 0 }, seeded: false };
}

export const hasNoPp = (pokemon: Pokemon): boolean => pokemon.moves.every((move) => move.pp <= 0);

/** One turn in progress. It works on its own copies, so callers' data is never changed. */
class Turn {
  readonly events: BattleEvent[] = [];
  readonly sides: Record<SideId, Side>;
  private readonly rng: Rng;

  constructor(battle: Battle, party: Pokemon[], rng: Rng) {
    this.sides = structuredClone({ mine: { ...battle.mine, party }, foe: battle.foe });
    this.rng = rng;
  }

  active(side: SideId): Pokemon {
    const pokemon = this.sides[side].party[0];
    if (!pokemon) throw new Error(`The ${side} side has no Pokémon`);
    return pokemon;
  }

  get over(): boolean {
    return this.active('mine').hp <= 0 || this.active('foe').hp <= 0;
  }

  private staged(side: SideId, name: Exclude<StageStat, 'acc' | 'evasion'>): number {
    return stat(this.active(side), name) * stageMultiplier(this.sides[side].stages[name]);
  }

  firstToMove(): SideId {
    const mine = this.staged('mine', 'speed');
    const foe = this.staged('foe', 'speed');
    if (mine === foe) return this.rng.next() < 0.5 ? 'mine' : 'foe';
    return mine > foe ? 'mine' : 'foe';
  }

  chooseFoeMove(): MoveId {
    const usable = this.active('foe').moves.filter((move) => move.pp > 0);
    return usable.length > 0 ? this.rng.pick(usable).id : 'STRUGGLE';
  }

  private hurt(side: SideId, wanted: number): number {
    const pokemon = this.active(side);
    const amount = Math.min(pokemon.hp, wanted);
    pokemon.hp -= amount;
    return amount;
  }

  private checkFainted(side: SideId) {
    if (this.active(side).hp <= 0) this.events.push({ type: 'fainted', who: side });
  }

  /** Returns whether the Pokémon is awake enough to act. */
  private canAct(side: SideId): boolean {
    const pokemon = this.active(side);
    if (pokemon.status?.kind !== 'SLEEP') return true;
    const turns = pokemon.status.turns ?? 0;
    if (turns > 0) {
      pokemon.status = { kind: 'SLEEP', turns: turns - 1 };
      this.events.push({ type: 'asleep', who: side });
      return false;
    }
    pokemon.status = null;
    this.events.push({ type: 'woke', who: side });
    return true;
  }

  act(by: SideId, chosen: MoveId) {
    if (!this.canAct(by)) return;
    const user = this.active(by);
    const id = hasNoPp(user) ? 'STRUGGLE' : chosen;
    const move = MOVES[id];
    const slot = user.moves.find((known) => known.id === id);
    if (slot) slot.pp = Math.max(0, slot.pp - 1);
    this.events.push({ type: 'used', by, move: id });

    if (move.accuracy !== null && this.rng.next() * 100 >= move.accuracy * stageMultiplier(this.sides[by].stages.acc)) {
      this.events.push({ type: 'missed', by });
      return;
    }
    if (move.category !== 'STATUS') this.strike(by, id);
    if (move.stages) this.shiftStages(by, move.stages);
    const status = move.inflicts?.status;
    if (move.category === 'STATUS' && (status === 'SLEEP' || status === 'POISON')) this.inflict(by, status);
    if (move.seeds) this.seed(by);
  }

  private strike(by: SideId, id: MoveId) {
    const move = MOVES[id];
    const to = other(by);
    const user = this.active(by);
    const target = this.active(to);
    const [attack, defense] = move.category === 'PHYSICAL' ? (['atk', 'def'] as const) : (['spatk', 'spdef'] as const);
    const critical = this.rng.next() < CRITICAL_CHANCE;
    const spread = 1 - this.rng.next() * 0.15;
    const sameType = SPECIES[user.species].types.includes(move.type) ? 1.5 : 1;
    const typeEffect = effectiveness(id, target.species);
    const base =
      (((2 * user.level) / 5 + 2) * (move.power === 'weight' ? 40 : move.power) * this.staged(by, attack)) /
        this.staged(to, defense) /
        50 +
      2;
    const damage = Math.floor(base * (critical ? 2 : 1) * spread * sameType * typeEffect);
    const amount = this.hurt(to, typeEffect === 0 ? 0 : Math.max(1, damage));
    this.events.push({ type: 'damage', to, amount, critical, effectiveness: typeEffect, hpLeft: target.hp });
    this.checkFainted(to);
  }

  private shiftStages(by: SideId, change: NonNullable<(typeof MOVES)[MoveId]['stages']>) {
    const on = change.target === 'self' ? by : other(by);
    const { stages } = this.sides[on];
    for (const name of STAGE_STATS) {
      const amount = change[name];
      if (!amount) continue;
      const next = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, stages[name] + amount));
      this.events.push({ type: 'stage', on, stat: name, change: next - stages[name] });
      stages[name] = next;
    }
  }

  private inflict(by: SideId, kind: 'SLEEP' | 'POISON') {
    const on = other(by);
    const target = this.active(on);
    const immune = kind === 'POISON' && SPECIES[target.species].types.includes('POISON');
    if (target.status || immune) {
      this.events.push({ type: 'failed', by });
      return;
    }
    target.status = kind === 'SLEEP' ? { kind, turns: this.rng.int(1, 3) } : { kind };
    this.events.push({ type: 'status', on, status: kind });
  }

  private seed(by: SideId) {
    const on = other(by);
    if (this.sides[on].seeded || SPECIES[this.active(on).species].types.includes('GRASS')) {
      this.events.push({ type: 'failed', by });
      return;
    }
    this.sides[on].seeded = true;
    this.events.push({ type: 'status', on, status: 'SEED' });
  }

  /** Poison and Leech Seed. Stops as soon as someone faints, so a turn never knocks out both sides. */
  endOfTurn() {
    for (const on of ['mine', 'foe'] as const) {
      const pokemon = this.active(on);
      const eighth = Math.max(1, Math.floor(maxHp(pokemon) / 8));
      for (const cause of ['POISON', 'SEED'] as const) {
        if (this.over) return;
        if (cause === 'POISON' ? pokemon.status?.kind !== 'POISON' : !this.sides[on].seeded) continue;
        const amount = this.hurt(on, eighth);
        this.events.push({ type: 'residual', on, cause, amount });
        if (cause === 'SEED') {
          const healed = this.active(other(on));
          healed.hp = Math.min(maxHp(healed), healed.hp + amount);
        }
        this.checkFainted(on);
      }
    }
  }
}

/** Plays one turn. A null move means the player spent the turn on an item or a switch. */
export function playTurn(
  battle: Battle,
  party: Pokemon[],
  mine: MoveId | null,
  rng: Rng,
): { battle: Battle; party: Pokemon[]; events: BattleEvent[] } {
  const turn = new Turn(battle, party, rng);
  const foeMove = turn.chooseFoeMove();
  const first = mine === null ? 'foe' : turn.firstToMove();
  const order: SideId[] = mine === null ? ['foe'] : [first, other(first)];
  for (const side of order) {
    if (turn.over) break;
    turn.act(side, side === 'foe' ? foeMove : (mine as MoveId));
  }
  turn.endOfTurn();

  const { party: nextParty, ...nextMine } = turn.sides.mine;
  return { battle: { ...battle, mine: nextMine, foe: turn.sides.foe }, party: nextParty, events: turn.events };
}
