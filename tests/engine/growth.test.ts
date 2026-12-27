import { expect, test } from 'vitest';
import type { MoveId } from '../../src/engine/data/moves';
import type { SpeciesId } from '../../src/engine/data/species';
import { type Battle, freshSide } from '../../src/engine/rules/battle';
import type { Pokemon } from '../../src/engine/rules/pokemon';
import { prompt } from '../../src/engine/step';
import type { GameInput, GameState } from '../../src/engine/types';
import { adventure, deepFreeze, plain, play, text, untilOver } from './helpers';

const knows = (...ids: MoveId[]) => ids.map((id) => ({ id, pp: 5 }));

/** One win short of a level, and sure to win. */
const almost = (species: SpeciesId, level: number, moves: MoveId[], overrides: Partial<Pokemon> = {}) =>
  plain(species, level - 1, { experience: level ** 3 - 1, moves: knows(...moves), ...overrides });

const foe = () => plain('RATTATA', 2, { hp: 1, moves: knows('GROWL') });

const facing = (party: Pokemon[], foes = [foe()], kind: Battle['kind'] = 'wild'): GameState =>
  deepFreeze(
    adventure({
      party,
      scene: {
        kind: 'battle',
        menu: 'main',
        battle: { kind, opponentName: 'Jill', foe: { party: foes, ...freshSide() }, mine: freshSide() },
      },
    }),
  );

const use = (move: MoveId): GameInput => ({ type: 'move', move });
const moveIds = (pokemon: Pokemon | undefined) => pokemon?.moves.map((move) => move.id);

const FOUR: MoveId[] = ['GROWL', 'SCRATCH', 'SWIFT', 'SMOKESCREEN'];
/** A Charmander that has just reached level 7, with no room for Ember. */
const fullCharmander = () => play(facing([almost('CHARMANDER', 7, FOUR)]), [use('SWIFT')]);

test('a move that does not fit is asked about after the battle', () => {
  const { state, reply } = fullCharmander();
  expect(state.scene).toEqual({ kind: 'learnMove', index: 0, move: 'EMBER' });
  expect(text(reply)).toContain('charmander went up to level 7!');
  expect(text(reply)).toContain(
    'Your charmander wants to learn ember, but it already knows growl, scratch, swift, and smokescreen. ' +
      'Which one should it forget? Or say no to skip ember.',
  );
  expect(text(reply)).not.toContain('You start walking');
});

test('naming a known move replaces it, at full pp', () => {
  const { state, reply } = play(fullCharmander().state, [use('GROWL')]);
  expect(state.party[0]?.moves).toEqual([
    { id: 'EMBER', pp: 25 },
    ...knows('SCRATCH', 'SWIFT', 'SMOKESCREEN').map((move) => (move.id === 'SWIFT' ? { ...move, pp: 4 } : move)),
  ]);
  expect(state.party[0]).not.toHaveProperty('pending');
  expect(state.scene).toEqual({ kind: 'travel', training: true });
  expect(text(reply)).toMatch(/^1, 2, and poof! Charmander forgot growl, and learned ember!/);
  expect(text(reply)).toContain('You start walking along the route again. Keep training, or move on?');
});

test.each([[{ type: 'no' }], [{ type: 'skip' }], [{ type: 'goBack' }], [use('EMBER')]] satisfies [GameInput][])(
  'a new move can be skipped: %j',
  (input) => {
    const { state, reply } = play(fullCharmander().state, [input]);
    expect(moveIds(state.party[0])).toEqual(FOUR);
    expect(state.party[0]).not.toHaveProperty('pending');
    expect(state.scene).toEqual({ kind: 'travel', training: true });
    expect(text(reply)).toContain('Charmander did not learn ember.');
  },
);

test.each([[use('LICK')], [{ type: 'move' }], [{ type: 'yes' }], [{ type: 'train' }]] satisfies [GameInput][])(
  'anything else repeats the question: %j',
  (input) => {
    const asked = fullCharmander().state;
    const { state, reply } = play(asked, [input]);
    expect(state).toEqual(asked);
    expect(text(reply)).toContain(text(prompt(asked)));
  },
);

test('several new moves are asked about in order', () => {
  const learner = plain('BULBASAUR', 14, {
    experience: 15 ** 3 - 1,
    moves: knows('TACKLE', 'GROWL', 'LEECH_SEED', 'VINE_WHIP'),
  });
  const first = play(facing([learner]), [use('TACKLE')]);
  expect(first.state.scene).toMatchObject({ kind: 'learnMove', move: 'POISON_POWDER' });
  const second = play(first.state, [use('GROWL')]);
  expect(second.state.scene).toMatchObject({ kind: 'learnMove', move: 'SLEEP_POWDER' });
  expect(text(second.reply)).toContain('knows tackle, poison powder, leech seed, and vine whip');
  const done = play(second.state, [{ type: 'no' }]);
  expect(moveIds(done.state.party[0])).toEqual(['TACKLE', 'POISON_POWDER', 'LEECH_SEED', 'VINE_WHIP']);
  expect(done.state.scene).toEqual({ kind: 'travel', training: true });
});

test('with a free slot nothing is asked', () => {
  const { state, reply } = play(facing([almost('CHARMANDER', 7, ['SWIFT'])]), [use('SWIFT')]);
  expect(moveIds(state.party[0])).toEqual(['SWIFT', 'EMBER']);
  expect(state.scene).toEqual({ kind: 'travel', training: true });
  expect(text(reply)).toContain('charmander learned ember!');
});

// ---- Evolution

const readyCaterpie = (overrides: Partial<Pokemon> = {}) => almost('CATERPIE', 7, ['TACKLE'], overrides);
const askedToEvolve = (overrides: Partial<Pokemon> = {}) => play(facing([readyCaterpie(overrides)]), [use('TACKLE')]);

test('reaching the right level asks about evolving, and yes does it', () => {
  const asked = askedToEvolve();
  expect(asked.state.scene).toEqual({ kind: 'evolve', index: 0 });
  expect(text(asked.reply)).toContain('What? Your caterpie is trying to evolve! Should it evolve?');
  const { state, reply } = play(asked.state, [{ type: 'yes' }]);
  expect(state.party[0]).toMatchObject({ species: 'METAPOD', level: 7 });
  expect(moveIds(state.party[0])).toEqual(['TACKLE', 'HARDEN']);
  expect(state.party[0]).not.toHaveProperty('pending');
  expect(reply.lines[0]).toEqual({ sound: 'caught' });
  expect(text(reply)).toMatch(
    /^Congratulations! Your caterpie evolved into metapod! metapod learned harden! You start walking/,
  );
});

test('evolution can be refused, and it asks again at the next level', () => {
  const { state, reply } = play(askedToEvolve().state, [{ type: 'no' }]);
  expect(text(reply)).toContain('Your caterpie stopped evolving.');
  expect(state.scene).toEqual({ kind: 'travel', training: true });
  const [caterpie] = state.party;
  expect(caterpie?.species).toBe('CATERPIE');
  expect(caterpie).not.toHaveProperty('pending');
  if (!caterpie) throw new Error('unreachable');
  const same = play(facing([caterpie]), [use('TACKLE')]);
  expect(same.state.scene).toEqual({ kind: 'travel', training: true });
  const next = play(facing([{ ...caterpie, experience: 8 ** 3 - 1 }]), [use('TACKLE')]);
  expect(next.state.scene).toEqual({ kind: 'evolve', index: 0 });
});

test('new moves are settled before evolving', () => {
  // A saved game can hold a Pokémon with several levels' worth of experience still to come.
  const pidgey = almost('PIDGEY', 18, FOUR, { level: 12 });
  const { state } = play(facing([pidgey]), [use('SWIFT')]);
  expect(state.party[0]?.level).toBe(18);
  const kinds: string[] = [];
  let current = state;
  while (current.scene.kind !== 'travel') {
    kinds.push(current.scene.kind);
    current = play(current, [{ type: current.scene.kind === 'evolve' ? 'yes' : 'no' }]).state;
  }
  expect(kinds).toEqual(['learnMove', 'evolve']);
  expect(current.party[0]?.species).toBe('PIDGEOTTO');
});

test('Pikachu never asks', () => {
  const { state } = play(facing([almost('PIKACHU', 50, ['SWIFT'])]), [use('SWIFT')]);
  expect(state.party[0]?.level).toBe(50);
  expect(state.scene.kind).not.toBe('evolve');
});

// ---- Several questions at once

const TRAINER_FOES = () => [foe(), foe()];
/** Both of these gain a move and an evolution from one win. */
const pidgey = () => almost('PIDGEY', 18, FOUR, { level: 12 });
const bulbasaur = () => almost('BULBASAUR', 16, ['TACKLE', 'GROWL', 'LEECH_SEED', 'VINE_WHIP'], { level: 14 });

test('every question is asked, about the right Pokémon', () => {
  const start = facing([pidgey(), bulbasaur()], TRAINER_FOES(), 'trainer');
  const won = play(start, [use('SWIFT'), { type: 'switch', species: 'BULBASAUR' }, use('TACKLE')]);
  let { state } = won;
  const asked: string[] = [];
  while (state.scene.kind !== 'travel') {
    const { scene } = state;
    if (scene.kind !== 'learnMove' && scene.kind !== 'evolve') throw new Error(`Unexpected ${scene.kind}`);
    asked.push(`${state.party[scene.index]?.species} ${scene.kind === 'learnMove' ? scene.move : scene.kind}`);
    const replacing = scene.kind === 'learnMove' && scene.move === 'POISON_POWDER';
    const answer: GameInput = replacing ? use('GROWL') : { type: scene.kind === 'evolve' ? 'yes' : 'no' };
    state = play(state, [answer]).state;
  }
  expect(asked).toEqual([
    'BULBASAUR POISON_POWDER',
    'BULBASAUR SLEEP_POWDER',
    'BULBASAUR evolve',
    'PIDGEY QUICK_ATTACK',
    'PIDGEY evolve',
  ]);
  expect(state.party.map((p) => p.species)).toEqual(['IVYSAUR', 'PIDGEOTTO']);
  expect(state.party.map(moveIds)).toEqual([['TACKLE', 'POISON_POWDER', 'LEECH_SEED', 'VINE_WHIP'], FOUR]);
  for (const pokemon of state.party) expect(pokemon).not.toHaveProperty('pending');
});

test('no question is asked during a battle', () => {
  const { state } = play(facing([pidgey()], TRAINER_FOES(), 'trainer'), [use('SWIFT')]);
  expect(state.scene.kind).toBe('battle');
  expect(state.party[0]?.pending).toEqual({ moves: ['QUICK_ATTACK'], evolve: true });
});

test('a question left over from a blackout is asked after it', () => {
  const winner = pidgey();
  const bully = plain('ONIX', 60, { moves: knows('ROCK_THROW') });
  const start = facing([winner], [foe(), bully], 'trainer');
  let { state } = play(start, [use('SWIFT')]);
  state = untilOver(state, 'GROWL').state;
  expect(state.scene.kind).toBe('blackout');
  const { state: after, reply } = play(state, [{ type: 'yes' }]);
  expect(after.scene).toEqual({ kind: 'learnMove', index: 0, move: 'QUICK_ATTACK' });
  expect(after.location).toBe('PALLET_TOWN');
  expect(text(reply)).toContain('Your nearly dead body was transported back to pallet town');
  expect(text(reply)).toContain('wants to learn quick attack');
  expect(text(play(after, [{ type: 'no' }, { type: 'no' }]).reply)).not.toContain('walking along the route');
});
