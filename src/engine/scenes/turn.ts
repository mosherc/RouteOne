import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import { MOVES, type MoveId, type StageStat } from '../data/moves';
import { BADGES, SPECIAL_TRAINERS } from '../data/special-trainers';
import { TRAINER_DEFEATS, VOICE_NAMES, YOUNGSTER_JOEY } from '../data/trainers';
import { count, narrate, oak, PAUSE, rival } from '../reply';
import type { Rng } from '../rng';
import { type Battle, type BattleEvent, freshSide, other, playTurn, type SideId } from '../rules/battle';
import { gainExperience } from '../rules/experience';
import { heal, maxHp, nameOf, type Pokemon, type StatusKind } from '../rules/pokemon';
import type { GameState, Line, Scene, SpecialTrainerId, StepResult } from '../types';
import { speak } from './challenge';
import { carryOn } from './growth';
import { turnBack } from './journey';
import { sayThenPrompt } from './meta';
import { nextInGym, trainerName } from './prompt';

const LOW_HP = 0.34;

const STAT_NAMES: Record<StageStat, string> = {
  atk: 'attack',
  def: 'defense',
  spatk: 'special attack',
  spdef: 'special defense',
  speed: 'speed',
  acc: 'accuracy',
  evasion: 'evasiveness',
};

const STATUS_TEXT: Record<StatusKind | 'CONFUSION' | 'SEED', string> = {
  SLEEP: 'fell asleep!',
  POISON: 'was poisoned!',
  PARALYZE: 'is paralyzed!',
  BURN: 'was burned!',
  FREEZE: 'was frozen solid!',
  CONFUSION: 'became confused!',
  SEED: 'was seeded!',
};

const active = (party: Pokemon[]): Pokemon => {
  const [first] = party;
  if (!first) throw new Error('A battle needs a Pokémon on both sides');
  return first;
};

/** Moves the Pokémon at an index to the front, trading places with the active one. */
export function sendOut(party: Pokemon[], index: number): Pokemon[] {
  const chosen = party[index];
  if (!chosen) throw new Error(`No Pokémon at ${index}`);
  return party.map((pokemon, i) => (i === 0 ? chosen : i === index ? active(party) : pokemon));
}

const foeOwner = (battle: Battle) => (battle.kind === 'wild' ? 'wild' : `${battle.opponentName}'s`);

function effectivenessText(value: number): string {
  if (value === 0) return 'It had no effect...';
  if (value <= 0.25) return "It's extremely ineffective...";
  if (value < 1) return "It's not very effective...";
  if (value >= 4) return "It's super duper effective!";
  return value > 1 ? "It's super effective!" : '';
}

function stageText(change: number): string {
  if (change === 0) return "won't change any further!";
  const strongly = Math.abs(change) > 1;
  if (change > 0) return strongly ? 'sharply rose!' : 'rose!';
  return strongly ? 'harshly fell!' : 'fell!';
}

function narrateEvents(state: GameState, battle: Battle, events: BattleEvent[]): Line[] {
  const pokemon: Record<SideId, Pokemon> = { mine: active(state.party), foe: active(battle.foe.party) };
  const name = (side: SideId) => nameOf(pokemon[side]);
  const full = (side: SideId) => `${side === 'mine' ? `${state.player.name}'s` : foeOwner(battle)} ${name(side)}`;

  const describe = (event: BattleEvent): string[] => {
    switch (event.type) {
      case 'used':
        return [`${full(event.by)} used ${MOVES[event.move].name}!`];
      case 'missed':
        return [`${full(event.by)}'s attack missed!`];
      case 'failed':
        return ['But it failed!'];
      case 'damage': {
        const { to, amount, hpLeft } = event;
        const lines = [effectivenessText(event.effectiveness)];
        if (event.effectiveness === 0) return lines;
        if (event.critical) lines.unshift('A critical hit!');
        lines.push(`${full(other(to))} did ${amount} H P of damage to ${full(to)}.`);
        if (hpLeft > 0 && hpLeft / maxHp(pokemon[to]) < LOW_HP) lines.push(`${name(to)} only has ${hpLeft} H P left!`);
        return lines;
      }
      case 'stage':
        return [`${full(event.on)}'s ${STAT_NAMES[event.stat]} ${stageText(event.change)}`];
      case 'status':
        return [`${full(event.on)} ${STATUS_TEXT[event.status]}`];
      case 'asleep':
        return [`${full(event.who)} is fast asleep.`];
      case 'woke':
        return [`${full(event.who)} woke up!`];
      case 'flinched':
        return [`${full(event.who)} flinched!`];
      case 'paralyzed':
        return [`${full(event.who)} is paralyzed! It can't move!`];
      case 'frozen':
        return [`${full(event.who)} is frozen solid!`];
      case 'thawed':
        return [`${full(event.who)} thawed out!`];
      case 'confused':
        return [`${full(event.who)} is confused!`];
      case 'snappedOut':
        return [`${full(event.who)} snapped out of its confusion!`];
      case 'hurtItself':
        return [`It hurt itself in its confusion, and lost ${event.amount} H P.`];
      case 'healed':
        return [`${full(event.who)} got ${event.amount} H P back.`];
      case 'fled':
        return [event.who === 'mine' ? 'You got away safely!' : `${full(event.who)} got away!`];
      case 'hits':
        return [`It hit ${count(event.count, 'time')}!`];
      case 'residual':
        if (event.cause === 'SEED') return [`Leech seed drained ${event.amount} H P from ${full(event.on)}.`];
        return [`${full(event.on)} lost ${event.amount} H P to ${event.cause === 'POISON' ? 'poison' : 'its burn'}.`];
      case 'fainted':
        return event.who === 'mine' ? [`Your ${name('mine')} has fainted!`] : [];
    }
  };
  return events.flatMap(describe).filter(Boolean).map(narrate);
}

function beatSpecialTrainer(state: GameState, id: SpecialTrainerId, lines: Line[]): StepResult {
  const { defeat, badge, drops, after, gymLevel } = SPECIAL_TRAINERS[id];
  lines.push(speak(state, id, defeat));
  let won: GameState = { ...state, beaten: [...state.beaten, id] };
  const { gym } = LOCATIONS[state.location];
  const next = gymLevel && gym && nextInGym(won, gym);
  if (next) lines.push(narrate(`${trainerName(state, next)} is next! Say go to the gym when you are ready.`));
  if (drops) {
    lines.push(narrate(`You found a ${ITEMS[drops].name} on the ground! You put it in your bag.`));
    won = { ...won, bag: { ...won.bag, [drops]: (won.bag[drops] ?? 0) + 1 } };
  }
  if (badge) {
    lines.push({ sound: 'caught' }, narrate(`${state.player.name} received the ${BADGES[badge]}!`), PAUSE);
    won = { ...won, badges: [...won.badges, badge] };
  }
  if (after) lines.push(narrate(after));
  return carryOn(won, lines);
}

function beatTrainer(state: GameState, battle: Battle, lines: Line[], rng: Rng): StepResult {
  const levels = battle.foe.party.reduce((sum, pokemon) => sum + pokemon.level, 0);
  const agreed = battle.trainerId && SPECIAL_TRAINERS[battle.trainerId].prize;
  const prize = agreed ?? Math.round(levels * (30 + rng.next() * 25));
  const money = state.money + prize;
  const { name } = state.player;
  lines.push(
    narrate(`${name} earned ${prize} PokieDollars from ${battle.opponentName}. You now have ${money} dollars.`),
  );
  if (battle.trainerId) return beatSpecialTrainer({ ...state, money }, battle.trainerId, lines);

  const defeat = battle.opponentName === 'Joey' ? YOUNGSTER_JOEY.defeat : rng.pick(TRAINER_DEFEATS);
  if (battle.kind !== 'rival') {
    lines.push({ say: defeat, voice: { trainer: battle.voice ?? rng.pick(VOICE_NAMES) } });
    return carryOn({ ...state, money }, lines);
  }
  lines.push(
    rival(state, defeat),
    rival(state, "Anyway, I'll heal your pokemon for you, but only because gramps makes me! Smell ya later!"),
    PAUSE,
    oak(state, `Before you head out ${name}, take these pokeballs and potions to start your journey. Good luck!`),
    PAUSE,
  );
  const { bag } = state;
  return carryOn(
    {
      ...state,
      money,
      party: state.party.map(heal),
      bag: { ...bag, POKEBALL: (bag.POKEBALL ?? 0) + 5, POTION: (bag.POTION ?? 0) + 5 },
    },
    lines,
  );
}

const HELPER_SHARE = 0.5;

/** Gives experience for a beaten opponent to everyone who faced it and still stands. */
function grow(state: GameState, loser: Pokemon, battle: Battle, lines: Line[], rng: Rng): GameState {
  const party = state.party.map((pokemon, index) => {
    const helped = battle.fought?.includes(index) ?? false;
    if (pokemon.hp <= 0 || (index > 0 && !helped)) return pokemon;
    const won = gainExperience(pokemon, loser, battle.kind !== 'wild', rng, index === 0 ? 1 : HELPER_SHARE);
    const mine = nameOf(won.pokemon);
    lines.push(narrate(`${mine} gained ${won.gained} experience${index === 0 ? '' : ' for helping'}.`));
    if (won.levels > 0) lines.push(narrate(`${mine} went up to level ${won.pokemon.level}!`));
    lines.push(...won.learned.map((move) => narrate(`${mine} learned ${MOVES[move].name}!`)));
    return won.pokemon;
  });
  return { ...state, party };
}

function foeFainted(state: GameState, battle: Battle, lines: Line[], rng: Rng): StepResult {
  const loser = active(battle.foe.party);
  lines.push(narrate(`${state.player.name} defeated ${foeOwner(battle)} ${nameOf(loser)}!`));
  // Both can faint at once. Whoever fainted learns nothing from it.
  const standing = active(state.party).hp > 0;
  const grown = grow(state, loser, battle, lines, rng);
  const healthy = grown.party.findIndex((pokemon) => pokemon.hp > 0);
  if (healthy < 0) return mineFainted(grown, battle, lines);

  const nextIndex = battle.foe.party.findIndex((pokemon) => pokemon.hp > 0);
  if (nextIndex > 0) {
    const party = sendOut(battle.foe.party, nextIndex);
    const next = active(party);
    lines.push(narrate(`${battle.opponentName} sent out level ${next.level} ${nameOf(next)}!`));
    const menu = standing ? 'main' : 'mustSwitch';
    const scene: Scene = {
      kind: 'battle',
      menu,
      battle: { ...battle, foe: { party, ...freshSide() }, fought: [] },
    };
    return sayThenPrompt({ ...grown, scene }, ...lines);
  }
  const after: GameState = { ...grown, party: sendOut(grown.party, healthy) };
  return battle.kind === 'wild' ? carryOn(after, lines) : beatTrainer(after, battle, lines, rng);
}

function mineFainted(state: GameState, battle: Battle, lines: Line[]): StepResult {
  if (state.party.some((pokemon) => pokemon.hp > 0)) {
    return sayThenPrompt({ ...state, scene: { kind: 'battle', menu: 'mustSwitch', battle } }, ...lines);
  }
  const { name } = state.player;
  lines.push(narrate(`${name} is out of usable Pokemon! ${name} blacked out!`));
  const free = battle.kind === 'rival';
  const dropped = free ? 0 : Math.floor(state.money / 3);
  if (dropped > 0) lines.push(narrate(`${name} dropped ${count(dropped, 'PokieDollar')} and ran off!`));
  return sayThenPrompt(
    { ...turnBack(state), money: state.money - dropped, scene: { kind: 'blackout', free } },
    ...lines,
  );
}

/**
 * Plays a turn and says what happened, after any opening lines.
 * A null move means the turn went on an item or a switch.
 */
export function takeTurn(state: GameState, battle: Battle, move: MoveId | null, opening: Line[], rng: Rng): StepResult {
  const turn = playTurn(battle, state.party, move, rng);
  const lines = [...opening, ...narrateEvents(state, battle, turn.events)];
  const next: GameState = {
    ...state,
    party: turn.party,
    scene: { kind: 'battle', menu: 'main', battle: turn.battle },
  };
  if (turn.events.some(({ type }) => type === 'fled')) return carryOn(next, lines);
  if (active(turn.battle.foe.party).hp <= 0) return foeFainted(next, turn.battle, lines, rng);
  if (active(turn.party).hp <= 0) return mineFainted(next, turn.battle, lines);
  return sayThenPrompt(next, ...lines);
}
