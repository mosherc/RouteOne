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

const ROAD: LocationId[] = ['PALLET_TOWN', 'ROUTE_1', 'VIRIDIAN_CITY', 'ROUTE_2', 'VIRIDIAN_FOREST', 'PEWTER_CITY'];
const READY = 14;
const PARTNER_READY = 9;
const BALLS = 5;

const lead = ({ party }: GameState): Pokemon => {
  if (!party[0]) throw new Error('The party is empty');
  return party[0];
};

/** Pikachu can't hurt Brock's Pokémon much, but a Mankey can. The others manage alone. */
const wantsMankey = ({ party }: GameState) =>
  party.some((p) => p.species === 'PIKACHU') && !party.some((p) => p.species === 'MANKEY');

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

  const catching = battle.kind === 'wild' && foe.species === 'MANKEY' && wantsMankey(state);
  if (catching && (state.bag.POKEBALL ?? 0) > 0) return { type: 'useItem', item: 'POKEBALL' };
  if (mine.hp < maxHp(mine) / 3 && (state.bag.POTION ?? 0) > 0) return { type: 'useItem', item: 'POTION' };
  const usable = mine.moves.filter(({ pp }) => pp > 0);
  const [move] = usable.toSorted((a, b) => worth(mine, b.id, foe.species) - worth(mine, a.id, foe.species));
  return { type: 'move', move: move?.id ?? mine.moves[0]?.id ?? 'TACKLE' };
}

/** One step along the road towards a place. */
function towards(state: GameState, target: LocationId): GameInput {
  if (state.location === 'ROUTE_22') return { type: 'goTo', location: 'VIRIDIAN_CITY' };
  const here = ROAD.indexOf(state.location);
  return { type: 'goTo', location: ROAD[here + Math.sign(ROAD.indexOf(target) - here)] ?? 'ROUTE_1' };
}

function explore(state: GameState): GameInput {
  const mine = lead(state);
  const worn = state.party.some((p) => p.hp < maxHp(p) / 2) || mine.moves.every(({ pp }) => pp < 4);
  const place = LOCATIONS[state.location];
  const hasCenter = place.kind === 'city' && place.buildings.includes('POKECENTER');
  if (worn) {
    if (hasCenter) return { type: 'visitCenter' };
    return towards(state, state.location === 'VIRIDIAN_FOREST' ? 'PEWTER_CITY' : 'VIRIDIAN_CITY');
  }
  const levels = state.party.map((p) => p.level);
  if (!wantsMankey(state) && Math.max(...levels) >= READY && Math.min(...levels) >= PARTNER_READY) {
    return state.location === 'PEWTER_CITY' ? { type: 'gym' } : towards(state, 'PEWTER_CITY');
  }
  if (place.kind === 'route') return { type: 'train' };
  if (state.location !== 'VIRIDIAN_CITY') return towards(state, 'VIRIDIAN_FOREST');
  const hasBall = (state.bag.POKEBALL ?? 0) > 0;
  if (wantsMankey(state) && !hasBall && state.money >= BALLS * (ITEMS.POKEBALL.price ?? 0))
    return { type: 'visitMart' };
  return wantsMankey(state) && hasBall ? { type: 'goTo', location: 'ROUTE_22' } : { type: 'goTo', location: 'ROUTE_2' };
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
    case 'rivalChallenge':
      return { type: 'no' };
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

function playChapter(starter: StarterId, seed: number) {
  const rng = seededRng(seed);
  let state = step(newGame(rng), { type: 'launch' }, rng).state;
  let battles = 0;
  for (let turn = 1; turn <= 5000; turn++) {
    const before = state.scene.kind;
    const input = decide(state, starter);
    const result = step(state, input, rng);
    state = result.state;
    if (state.scene.kind === 'battle' && before !== 'battle') battles++;

    const context = `${starter} ${seed}, turn ${turn}, ${JSON.stringify(input)}`;
    const ssml = render(result.reply.lines, 'https://example.com/audio');
    expect(ssml.length, context).toBeLessThanOrEqual(8000);
    expect(ssml.match(/<audio/g)?.length ?? 0, context).toBeLessThanOrEqual(5);
    if (state.badges.length > 0) return { state, battles };
  }
  throw new Error(
    `${starter} ${seed} never got the badge: ${JSON.stringify(state.party.map((p) => [p.species, p.level]))}`,
  );
}

test.each(STARTERS)(
  'a sensible player who chose %s can earn the Boulder Badge',
  (starter) => {
    const battles = Array.from({ length: 10 }, (_, seed) => {
      const played = playChapter(starter, seed);
      expect(played.state).toMatchObject({ badges: ['BOULDER'], beaten: ['LIAM', 'BROCK'] });
      return played.battles;
    }).sort((a, b) => a - b);
    console.log(`${starter}: ${battles[5]} battles to the badge (${battles[0]} to ${battles[9]})`);
  },
  60_000,
);
