import { MOVES, type Move, type MoveId, type StageStat } from '../data/moves';
import { effectiveness, SPECIES } from '../data/species';
import type { VoiceName } from '../data/trainers';
import type { PokemonType } from '../data/type-chart';
import type { Rng } from '../rng';
import type { SpecialTrainerId } from '../types';
import { maxHp, type Pokemon, type StatusKind, stat } from './pokemon';

export type Stages = Record<StageStat, number>;
export type SideId = 'mine' | 'foe';

export interface Side {
  /** The first Pokémon is the active one. */
  party: Pokemon[];
  stages: Stages;
  seeded: boolean;
  /** Turns of confusion left. */
  confused?: number;
}

export interface Battle {
  kind: 'rival' | 'trainer' | 'wild';
  opponentName: string;
  /** Set for trainers who only battle until they are beaten. */
  trainerId?: SpecialTrainerId;
  voice?: VoiceName;
  foe: Side;
  mine: Omit<Side, 'party'>;
  /** Places in the party of those who faced the current opponent, besides the active one. */
  fought?: number[];
}

export type BattleEvent =
  | { type: 'used'; by: SideId; move: MoveId }
  | { type: 'missed' | 'failed'; by: SideId }
  | { type: 'damage'; to: SideId; amount: number; critical: boolean; effectiveness: number; hpLeft: number }
  /** A change of 0 means the stat was already at its limit. */
  | { type: 'stage'; on: SideId; stat: StageStat; change: number }
  /** How many times a multi-hit move struck. */
  | { type: 'hits'; count: number }
  | { type: 'status'; on: SideId; status: StatusKind | 'CONFUSION' | 'SEED' }
  | {
      type: 'asleep' | 'woke' | 'flinched' | 'paralyzed' | 'frozen' | 'thawed' | 'confused' | 'snappedOut';
      who: SideId;
    }
  | { type: 'hurtItself'; who: SideId; amount: number }
  | { type: 'residual'; on: SideId; cause: 'POISON' | 'BURN' | 'SEED'; amount: number }
  | { type: 'healed'; who: SideId; amount: number }
  | { type: 'fainted' | 'fled'; who: SideId };

const MAX_STAGE = 6;
const CRITICAL_CHANCE = 0.0625;
const FULL_PARALYSIS_CHANCE = 0.25;
const THAW_CHANCE = 0.2;
const CONFUSED_HIT_CHANCE = 0.5;
const CONFUSED_HIT_POWER = 40;
/** How many hits a two-to-five-hit move lands, each as likely as the others. */
const HIT_COUNTS = [2, 2, 2, 3, 3, 3, 4, 5] as const;
/** Power against targets lighter than each weight, for moves that go by weight. */
const POWER_BY_WEIGHT = [
  [10, 20],
  [25, 40],
  [50, 60],
  [100, 80],
  [200, 100],
] as const;
const IMMUNE_TYPES: Partial<Record<StatusKind, readonly PokemonType[]>> = {
  BURN: ['FIRE'],
  FREEZE: ['ICE'],
  POISON: ['POISON', 'STEEL'],
};
/** Multipliers for stages -6 to +6. */
const STAGE_MULTIPLIERS = [0.33, 0.36, 0.43, 0.5, 0.6, 0.75, 1, 1.33, 1.66, 2, 2.33, 2.66, 3];
const STAGE_STATS: readonly StageStat[] = ['atk', 'def', 'spatk', 'spdef', 'speed', 'acc', 'evasion'];

const clampStage = (stage: number) => Math.max(-MAX_STAGE, Math.min(MAX_STAGE, stage));
const stageMultiplier = (stage: number) => STAGE_MULTIPLIERS[clampStage(stage) + MAX_STAGE] ?? 1;

export const other = (side: SideId): SideId => (side === 'mine' ? 'foe' : 'mine');

const powerAgainst = (target: Pokemon): number =>
  POWER_BY_WEIGHT.find(([limit]) => SPECIES[target.species].weight < limit)?.[1] ?? 120;

/** The state a Pokémon has when it enters battle. */
export function freshSide(): Omit<Side, 'party'> {
  return { stages: { atk: 0, def: 0, spatk: 0, spdef: 0, speed: 0, acc: 0, evasion: 0 }, seeded: false };
}

export const hasNoPp = (pokemon: Pokemon): boolean => pokemon.moves.every((move) => move.pp <= 0);

/** One turn in progress. It works on its own copies, so callers' data is never changed. */
class Turn {
  readonly events: BattleEvent[] = [];
  readonly sides: Record<SideId, Side>;
  private readonly acted = new Set<SideId>();
  private readonly flinching = new Set<SideId>();
  private readonly rng: Rng;
  private readonly wild: boolean;
  private fled = false;

  constructor(battle: Battle, party: Pokemon[], rng: Rng) {
    this.sides = structuredClone({ mine: { ...battle.mine, party }, foe: battle.foe });
    this.rng = rng;
    this.wild = battle.kind === 'wild';
  }

  active(side: SideId): Pokemon {
    const pokemon = this.sides[side].party[0];
    if (!pokemon) throw new Error(`The ${side} side has no Pokémon`);
    return pokemon;
  }

  get over(): boolean {
    return this.fled || this.active('mine').hp <= 0 || this.active('foe').hp <= 0;
  }

  private staged(side: SideId, name: Exclude<StageStat, 'acc' | 'evasion'>): number {
    return stat(this.active(side), name) * stageMultiplier(this.sides[side].stages[name]);
  }

  private speed(side: SideId): number {
    return this.staged(side, 'speed') * (this.active(side).status?.kind === 'PARALYZE' ? 0.25 : 1);
  }

  firstToMove(moves: Record<SideId, MoveId>): SideId {
    const priority = (side: SideId) => MOVES[moves[side]].priority ?? 0;
    if (priority('mine') !== priority('foe')) return priority('mine') > priority('foe') ? 'mine' : 'foe';
    const mine = this.speed('mine');
    const foe = this.speed('foe');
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

  private restore(side: SideId, wanted: number): number {
    const pokemon = this.active(side);
    const amount = Math.min(maxHp(pokemon) - pokemon.hp, wanted);
    pokemon.hp += amount;
    return amount;
  }

  private checkFainted(side: SideId) {
    if (this.active(side).hp <= 0) this.events.push({ type: 'fainted', who: side });
  }

  /** Works through whatever might stop a Pokémon from acting. Returns whether it can. */
  private canAct(who: SideId): boolean {
    const pokemon = this.active(who);
    if (pokemon.status?.kind === 'SLEEP') {
      const turns = pokemon.status.turns ?? 0;
      if (turns > 0) {
        pokemon.status = { kind: 'SLEEP', turns: turns - 1 };
        this.events.push({ type: 'asleep', who });
        return false;
      }
      pokemon.status = null;
      this.events.push({ type: 'woke', who });
    }
    if (pokemon.status?.kind === 'FREEZE') {
      if (this.rng.next() >= THAW_CHANCE) {
        this.events.push({ type: 'frozen', who });
        return false;
      }
      pokemon.status = null;
      this.events.push({ type: 'thawed', who });
    }
    if (this.flinching.has(who)) {
      this.events.push({ type: 'flinched', who });
      return false;
    }
    if (this.hitsItself(who)) return false;
    if (pokemon.status?.kind === 'PARALYZE' && this.rng.next() < FULL_PARALYSIS_CHANCE) {
      this.events.push({ type: 'paralyzed', who });
      return false;
    }
    return true;
  }

  private hitsItself(who: SideId): boolean {
    const side = this.sides[who];
    if (!side.confused) return false;
    side.confused -= 1;
    if (side.confused === 0) {
      this.events.push({ type: 'snappedOut', who });
      return false;
    }
    this.events.push({ type: 'confused', who });
    if (this.rng.next() >= CONFUSED_HIT_CHANCE) return false;
    const damage = this.baseDamage(who, who, CONFUSED_HIT_POWER, 'PHYSICAL');
    this.events.push({ type: 'hurtItself', who, amount: this.hurt(who, Math.max(1, Math.floor(damage))) });
    this.checkFainted(who);
    return true;
  }

  act(by: SideId, chosen: MoveId) {
    this.acted.add(by);
    if (!this.canAct(by)) return;
    const user = this.active(by);
    const id = hasNoPp(user) ? 'STRUGGLE' : chosen;
    const move = MOVES[id];
    const slot = user.moves.find((known) => known.id === id);
    if (slot) slot.pp = Math.max(0, slot.pp - 1);
    this.events.push({ type: 'used', by, move: id });

    if (this.misses(by, move)) {
      this.events.push({ type: 'missed', by });
    } else if (move.category === 'STATUS' || this.strike(by, id)) {
      this.applyEffects(by, id);
    }
    if (move.faints) {
      this.hurt(by, user.hp);
      this.checkFainted(by);
    }
  }

  private misses(by: SideId, { accuracy }: Move): boolean {
    if (accuracy === null) return false;
    const { acc } = this.sides[by].stages;
    // Battles saved before evasion existed don't have it.
    const evasion = this.sides[other(by)].stages.evasion ?? 0;
    return this.rng.next() * 100 >= accuracy * stageMultiplier(acc - evasion);
  }

  private baseDamage(by: SideId, to: SideId, power: number, category: 'PHYSICAL' | 'SPECIAL', halved = false): number {
    const { level, status } = this.active(by);
    const [attack, defense] = category === 'PHYSICAL' ? (['atk', 'def'] as const) : (['spatk', 'spdef'] as const);
    const burned = category === 'PHYSICAL' && status?.kind === 'BURN' ? 0.5 : 1;
    const guard = this.staged(to, defense) * (halved ? 0.5 : 1);
    return (((2 * level) / 5 + 2) * power * this.staged(by, attack) * burned) / guard / 50 + 2;
  }

  /** Returns whether the target was hurt at all. */
  private strike(by: SideId, id: MoveId): boolean {
    const move = MOVES[id];
    if (move.category === 'STATUS') return false;
    const to = other(by);
    const target = this.active(to);
    const sameType = SPECIES[this.active(by).species].types.includes(move.type) ? 1.5 : 1;
    const typeEffect = effectiveness(id, target.species);
    if (typeEffect === 0) {
      this.events.push({ type: 'damage', to, amount: 0, critical: false, effectiveness: 0, hpLeft: target.hp });
      return false;
    }

    const power = move.power === 'weight' ? powerAgainst(target) : move.power;
    const base = this.baseDamage(by, to, power, move.category, move.faints);
    const wanted = this.hitCount(move);
    let amount = 0;
    let critical = false;
    let count = 0;
    while (count < wanted && target.hp > 0) {
      const crit = this.rng.next() < CRITICAL_CHANCE * (move.highCritical ? 2 : 1);
      const spread = 1 - this.rng.next() * 0.15;
      amount += this.hurt(to, Math.max(1, Math.floor(base * (crit ? 2 : 1) * spread * sameType * typeEffect)));
      critical ||= crit;
      count++;
    }
    this.events.push({ type: 'damage', to, amount, critical, effectiveness: typeEffect, hpLeft: target.hp });
    if (move.hits) this.events.push({ type: 'hits', count });
    if (move.drains) this.recover(by, Math.max(1, Math.floor((amount * move.drains) / 100)));
    this.checkFainted(to);
    return true;
  }

  /** Returns whether there was anything to heal. */
  private recover(who: SideId, wanted: number): boolean {
    const amount = this.restore(who, wanted);
    if (amount > 0) this.events.push({ type: 'healed', who, amount });
    return amount > 0;
  }

  private flee(who: SideId) {
    this.fled = this.wild;
    this.events.push(this.wild ? { type: 'fled', who } : { type: 'failed', by: who });
  }

  private hitCount({ hits }: Move): number {
    if (!hits) return 1;
    return hits[0] === hits[1] ? hits[0] : this.rng.pick(HIT_COUNTS);
  }

  /** Everything a move does besides damage. */
  private applyEffects(by: SideId, id: MoveId) {
    const { stages, inflicts, seeds, flinch, heals, flees } = MOVES[id];
    if (flees) this.flee(by);
    if (heals && !this.recover(by, Math.floor((maxHp(this.active(by)) * heals) / 100))) {
      this.events.push({ type: 'failed', by });
    }
    const happens = (chance = 100) => chance >= 100 || this.rng.next() * 100 < chance;
    const targetStands = this.active(other(by)).hp > 0;
    if (stages && (targetStands || stages.target === 'self') && happens(stages.chance))
      this.shiftStages(by, id, stages);
    if (!targetStands) return;
    if (inflicts && happens(inflicts.chance)) this.inflict(by, id, inflicts.status);
    if (seeds) this.seed(by);
    if (flinch && !this.acted.has(other(by)) && happens(flinch)) this.flinching.add(other(by));
  }

  private shiftStages(by: SideId, id: MoveId, change: NonNullable<Move['stages']>) {
    const on = change.target === 'self' ? by : other(by);
    const { stages } = this.sides[on];
    for (const name of STAGE_STATS) {
      const amount = change[name];
      if (!amount) continue;
      const before = stages[name] ?? 0;
      stages[name] = clampStage(before + amount);
      const moved = stages[name] - before;
      if (moved !== 0 || MOVES[id].category === 'STATUS')
        this.events.push({ type: 'stage', on, stat: name, change: moved });
    }
  }

  private inflict(by: SideId, id: MoveId, status: StatusKind | 'CONFUSION') {
    const on = other(by);
    const side = this.sides[on];
    const target = this.active(on);
    if (status === 'CONFUSION' ? side.confused : target.status || this.resists(id, status, target)) {
      // A side effect that can't happen goes unmentioned.
      if (MOVES[id].category === 'STATUS') this.events.push({ type: 'failed', by });
      return;
    }
    if (status === 'CONFUSION') side.confused = this.rng.int(2, 5);
    else target.status = status === 'SLEEP' ? { kind: status, turns: this.rng.int(1, 3) } : { kind: status };
    this.events.push({ type: 'status', on, status });
  }

  private resists(id: MoveId, status: StatusKind, target: Pokemon): boolean {
    const { types } = SPECIES[target.species];
    // Ghosts can still be put to sleep by Normal moves, but Thunder Wave does nothing to Ground types.
    const typeResists = MOVES[id].type !== 'NORMAL' && effectiveness(id, target.species) === 0;
    return typeResists || types.some((type) => IMMUNE_TYPES[status]?.includes(type));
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

  /** Poison, burns and Leech Seed. Stops as soon as someone faints. */
  endOfTurn() {
    for (const on of ['mine', 'foe'] as const) {
      const pokemon = this.active(on);
      const eighth = Math.max(1, Math.floor(maxHp(pokemon) / 8));
      for (const cause of ['POISON', 'BURN', 'SEED'] as const) {
        if (this.over) return;
        if (cause === 'SEED' ? !this.sides[on].seeded : pokemon.status?.kind !== cause) continue;
        const amount = this.hurt(on, eighth);
        this.events.push({ type: 'residual', on, cause, amount });
        if (cause === 'SEED') this.restore(other(on), amount);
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
  const first = mine === null ? 'foe' : turn.firstToMove({ mine, foe: foeMove });
  const order: SideId[] = mine === null ? ['foe'] : [first, other(first)];
  for (const side of order) {
    if (turn.over) break;
    turn.act(side, side === 'foe' ? foeMove : (mine as MoveId));
  }
  turn.endOfTurn();

  const { party: nextParty, ...nextMine } = turn.sides.mine;
  return { battle: { ...battle, mine: nextMine, foe: turn.sides.foe }, party: nextParty, events: turn.events };
}
