import { expect, test } from 'vitest';
import { render } from '../../src/alexa/render';
import { ITEMS } from '../../src/engine/data/items';
import { LOCATIONS, type LocationId } from '../../src/engine/data/locations';
import { MOVES, type MoveId } from '../../src/engine/data/moves';
import { effectiveness, SPECIES, type SpeciesId } from '../../src/engine/data/species';
import { STARTERS, type StarterId } from '../../src/engine/data/starters';
import { seededRng } from '../../src/engine/rng';
import { maxHp, type Pokemon } from '../../src/engine/rules/pokemon';
import { newGame, step } from '../../src/engine/step';
import type { GameInput, GameState, SceneOf } from '../../src/engine/types';

const READY = 14;
const PARTNER_READY = 9;
const BALLS = 5;

const lead = ({ party }: GameState): Pokemon => {
  if (!party[0]) throw new Error('The party is empty');
  return party[0];
};

const has = ({ party }: GameState, ...species: SpeciesId[]) => party.some((p) => species.includes(p.species));

/** Who to catch next. Pikachu can't hurt Brock's Pokémon much, and fire and water can't hurt Misty's. */
function wanted(state: GameState): { species: SpeciesId; where: LocationId } | null {
  if (state.badges.length === 0) {
    return has(state, 'PIKACHU') && !has(state, 'MANKEY') ? { species: 'MANKEY', where: 'ROUTE_22' } : null;
  }
  const weak = has(state, 'CHARMANDER', 'CHARMELEON', 'CHARIZARD', 'SQUIRTLE', 'WARTORTLE', 'BLASTOISE');
  const reached = state.beaten.includes('BRIDGE_ROCKET');
  return weak && reached && !has(state, 'ODDISH', 'GLOOM') ? { species: 'ODDISH', where: 'ROUTE_24' } : null;
}

/** Roughly how much a move is worth to a Pokémon, against someone in particular if there is one. */
function worth(user: Pokemon, id: MoveId, target?: SpeciesId): number {
  const { power, accuracy, type, hits } = MOVES[id];
  const strength = (power === 'weight' ? 50 : power) * (hits ? 3 : 1) * ((accuracy ?? 100) / 100);
  const sameType = SPECIES[user.species].types.includes(type) ? 1.5 : 1;
  return strength * sameType * (target ? effectiveness(id, target) : 1);
}

function fight(state: GameState, { battle, menu }: SceneOf<'battle'>): GameInput {
  const foe = battle.foe.party[0];
  if (!foe) throw new Error('Nobody to fight');
  const mine = lead(state);
  const bestAgainst = (p: Pokemon) =>
    Math.max(...p.moves.map(({ id, pp }) => (pp > 0 ? worth(p, id, foe.species) : 0)));
  const bench = state.party.slice(1).filter((p) => p.hp > 0);
  const better = bench.toSorted((a, b) => bestAgainst(b) * b.level - bestAgainst(a) * a.level)[0];
  if (menu === 'mustSwitch' && better) return { type: 'switch', species: better.species };

  const value = (p: Pokemon) => bestAgainst(p) * p.level;
  if (battle.trainerId && better && value(better) > value(mine) * 1.5) {
    return { type: 'switch', species: better.species };
  }
  // Two Pokémon take turns, so that neither falls behind.
  const behind = bench.find((p) => p.level < mine.level && p.hp > maxHp(p) / 2);
  if (!battle.trainerId && behind) return { type: 'switch', species: behind.species };

  const catching = battle.kind === 'wild' && foe.species === wanted(state)?.species;
  if (catching && (state.bag.POKEBALL ?? 0) > 0) return { type: 'useItem', item: 'POKEBALL' };
  if (mine.hp < maxHp(mine) / 3 && (state.bag.POTION ?? 0) > 0) return { type: 'useItem', item: 'POTION' };
  const usable = mine.moves.filter(({ pp }) => pp > 0);
  const [move] = usable.toSorted((a, b) => worth(mine, b.id, foe.species) - worth(mine, a.id, foe.species));
  return { type: 'move', move: move?.id ?? mine.moves[0]?.id ?? 'TACKLE' };
}

/** The first step of the shortest way to somewhere. */
function towards(state: GameState, there: (place: LocationId) => boolean): GameInput {
  const paths = LOCATIONS[state.location].exits.map((exit) => ({ first: exit.direction, at: exit.to }));
  const seen = new Set<LocationId>([state.location]);
  // The list grows while it is read, so the nearest places come first.
  for (const { first, at } of paths) {
    if (there(at)) return { type: 'goTo', direction: first };
    if (seen.has(at)) continue;
    seen.add(at);
    paths.push(...LOCATIONS[at].exits.map((exit) => ({ first, at: exit.to })));
  }
  throw new Error(`No way from ${state.location}`);
}

const hasCenter = (place: LocationId) => LOCATIONS[place].buildings?.includes('POKECENTER') ?? false;
const isWorn = ({ party }: GameState) =>
  party.some((p) => p.hp < maxHp(p) / 2) || !party[0] || party[0].moves.every(({ pp }) => pp < 4);

/** Where to get ready, how strong to be, and where to go then. */
function plan({ badges, beaten }: GameState): { train: LocationId; level: number; partner: number; goal: LocationId } {
  if (badges.length === 0) {
    return { train: 'VIRIDIAN_FOREST', level: READY, partner: PARTNER_READY, goal: 'PEWTER_CITY' };
  }
  if (!beaten.includes('MIGUEL')) return { train: 'MT_MOON', level: 15, partner: 12, goal: 'ROUTE_4' };
  if (!beaten.includes('BRIDGE_ROCKET')) return { train: 'ROUTE_4', level: 18, partner: 15, goal: 'ROUTE_24' };
  return { train: 'ROUTE_24', level: 21, partner: 18, goal: 'CERULEAN_CITY' };
}

function explore(state: GameState): GameInput {
  const here = state.location;
  if (isWorn(state)) return hasCenter(here) ? { type: 'visitCenter' } : towards(state, hasCenter);

  const going = (to: LocationId) => towards(state, (place) => place === to);
  const target = wanted(state);
  if (target) {
    if ((state.bag.POKEBALL ?? 0) > 0) return here === target.where ? { type: 'train' } : going(target.where);
    const sold = LOCATIONS[here].buildings?.includes('POKEMART');
    if (state.money >= BALLS * (ITEMS.POKEBALL.price ?? 0)) {
      return sold
        ? { type: 'visitMart' }
        : towards(state, (place) => LOCATIONS[place].buildings?.includes('POKEMART') ?? false);
    }
  }
  const { train, level, partner, goal } = plan(state);
  const levels = state.party.map((p) => p.level);
  if (!target && Math.max(...levels) >= level && Math.min(...levels) >= partner) {
    return here === goal ? { type: 'gym' } : going(goal);
  }
  return LOCATIONS[here].kind === 'route' ? { type: 'train' } : going(train);
}

/** What a sensible player would say next. */
function decide(state: GameState, starter: StarterId): GameInput {
  const { scene } = state;
  switch (scene.kind) {
    case 'askGender':
    case 'askRivalGender':
      return { type: 'gender', value: 'girl' };
    case 'askName':
      return { type: 'name', value: 'Maximiliana' };
    case 'askRivalName':
      return { type: 'name', value: 'Bartholomew' };
    case 'chooseStarter':
      return scene.choice ? { type: 'yes' } : { type: 'pokemon', species: starter };
    case 'battle':
      return fight(state, scene);
    case 'travel':
      return explore(state);
    case 'center':
      return state.party.every((p) => p.hp === maxHp(p) && !p.status) ? { type: 'leave' } : { type: 'yes' };
    case 'mart':
      if (scene.quantity) return { type: 'yes' };
      return (state.bag.POKEBALL ?? 0) > 0 ? { type: 'leave' } : { type: 'buy', item: 'POKEBALL', quantity: BALLS };
    case 'challenge':
      if (scene.id === 'RIVAL_22') return { type: 'no' };
      if (!isWorn(state)) return { type: 'yes' };
      return hasCenter(state.location) ? { type: 'visitCenter' } : towards(state, hasCenter);
    case 'fossil':
      return { type: 'fossil', fossil: 'HELIX' };
    case 'learnMove': {
      const learner = state.party[scene.index];
      if (!learner) throw new Error('Nobody to learn');
      const [weakest] = learner.moves.toSorted((a, b) => worth(learner, a.id) - worth(learner, b.id));
      const gain = weakest && worth(learner, scene.move) > worth(learner, weakest.id);
      return gain ? { type: 'move', move: weakest.id } : { type: 'no' };
    }
    default:
      return { type: 'yes' };
  }
}

function playChapters(starter: StarterId, seed: number) {
  const rng = seededRng(seed);
  let state = step(newGame(rng), { type: 'launch' }, rng).state;
  let battles = 0;
  let first = 0;
  for (let turn = 1; turn <= 15000; turn++) {
    const before = state.scene.kind;
    const input = decide(state, starter);
    const result = step(state, input, rng);
    state = result.state;
    if (state.scene.kind === 'battle' && before !== 'battle') battles++;

    const context = `${starter} ${seed}, turn ${turn}, ${JSON.stringify(input)}`;
    const ssml = render(result.reply.lines, 'https://example.com/audio');
    expect(ssml.length, context).toBeLessThanOrEqual(8000);
    expect(ssml.match(/<audio/g)?.length ?? 0, context).toBeLessThanOrEqual(5);
    if (state.badges.length === 1 && first === 0) first = battles;
    if (state.badges.length === 2) return { state, first, second: battles - first };
  }
  throw new Error(
    `${starter} ${seed} never got both badges: ${state.location} ${state.beaten} ${JSON.stringify(state.party.map((p) => [p.species, p.level]))}`,
  );
}

test.each(STARTERS)(
  'a sensible player who chose %s can earn the Boulder and Cascade Badges',
  (starter) => {
    const played = Array.from({ length: 10 }, (_, seed) => playChapters(starter, seed));
    for (const { state } of played) expect(state).toMatchObject({ badges: ['BOULDER', 'CASCADE'], fossil: 'HELIX' });
    for (const badge of ['first', 'second'] as const) {
      const battles = played.map((result) => result[badge]).sort((a, b) => a - b);
      console.log(`${starter}: ${battles[5]} battles to the ${badge} badge (${battles[0]} to ${battles[9]})`);
    }
  },
  60_000,
);
