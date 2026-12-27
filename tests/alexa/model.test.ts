import { expect, test } from 'vitest';
import { CHAPTER_MOVES, CHAPTER_SPECIES } from '../../src/engine/data/chapter';
import { ITEM_IDS } from '../../src/engine/data/items';
import { DIRECTIONS, LOCATION_IDS } from '../../src/engine/data/locations';
import { intents, types } from './helpers';

const samples = intents.flatMap((intent) => intent.samples.map((sample) => [intent.name, sample] as const));

test.each([
  ['Pokemon', CHAPTER_SPECIES],
  ['Move', CHAPTER_MOVES],
  ['Item', ITEM_IDS],
  ['Location', LOCATION_IDS],
  ['Direction', DIRECTIONS],
  ['Gender', ['boy', 'girl']],
  ['Fossil', ['DOME', 'HELIX']],
])('slot type %s matches the engine', (name, ids) => {
  const values = types.find((type) => type.name === name)?.values ?? [];
  expect(values.map((value) => ('id' in value ? value.id : undefined)).sort()).toEqual([...ids].sort());
});

test('no way of saying a slot value means two things', () => {
  for (const type of types) {
    const said = type.values.flatMap(({ name }) => [name.value, ...('synonyms' in name ? (name.synonyms ?? []) : [])]);
    const lower = said.map((value) => value.toLowerCase());
    expect(new Set(lower).size, type.name).toBe(lower.length);
  }
});

test('no sample phrase appears twice', () => {
  const said = samples.map(([, sample]) => sample.toLowerCase());
  expect(said.filter((sample, i) => said.indexOf(sample) !== i)).toEqual([]);
});

test('each slot can be said on its own in only one intent', () => {
  const bare = samples.flatMap(([, sample]) => sample.match(/^\{(\w+)\}$/)?.[1] ?? []);
  expect(new Set(bare).size).toBe(bare.length);
});

test('samples use only characters Alexa accepts and slots that exist', () => {
  for (const intent of intents) {
    const slots: string[] = intent.slots?.map((slot) => slot.name) ?? [];
    for (const sample of intent.samples) {
      expect(sample).toMatch(/^[A-Za-z' .{}-]+$/);
      for (const [, name] of sample.matchAll(/\{(\w+)\}/g)) expect(slots, sample).toContain(name);
    }
  }
});

test('every custom intent has at least five samples and valid slot types', () => {
  const custom = new Set(types.map((type) => type.name));
  for (const intent of intents.filter(({ name }) => !name.startsWith('AMAZON.'))) {
    expect(intent.samples.length, intent.name).toBeGreaterThanOrEqual(5);
    for (const { type } of intent.slots ?? []) expect(type.startsWith('AMAZON.') || custom.has(type), type).toBe(true);
  }
});

test.each([
  ['FightIntent', "let's fight"],
  ['BagIntent', 'open bag'],
  ['SwitchPokemonIntent', 'switch pokemon'],
  ['SwitchPokemonIntent', 'switch {Pokemon}'],
  ['RunIntent', 'run away'],
  ['TrainIntent', 'train'],
  ['AMAZON.YesIntent', 'continue'],
  ['GoBackIntent', 'go back'],
  ['GoBackIntent', 'go back to the city'],
  ['LeaveIntent', 'leave'],
  ['LeaveIntent', 'leave the area'],
  ['HealIntent', 'heal my pokemon again'],
  ['PokeMartIntent', 'go to the pokie mart'],
  ['PokeCenterIntent', 'go to the pokie center'],
  ['NameIntent', 'my name is {Name}'],
  ['NameIntent', 'her name is {Name}'],
  ['AskItemsIntent', 'what do you have'],
  ['MoneyIntent', 'how much money do i have'],
  ['LeaveIntent', 'move on'],
  ['DirectionIntent', '{Direction}'],
  ['DirectionIntent', 'go {Direction}'],
  ['ChooseLocationIntent', 'go {Direction} to {Location}'],
  ['WhereAmIIntent', 'where am i'],
  ['GymIntent', 'gym'],
  ['GymIntent', 'go to the gym'],
  ['GymIntent', 'challenge misty'],
  ['FossilIntent', '{Fossil}'],
  ['FossilIntent', 'take the {Fossil}'],
  ['UseItemIntent', 'use the {Item} on {Pokemon}'],
  ['BoxIntent', 'box'],
  ['BoxIntent', 'open my box'],
  ['WithdrawIntent', 'withdraw {Pokemon}'],
  ['DepositIntent', 'deposit {Pokemon}'],
  ['AMAZON.NextIntent', 'more'],
])('%s hears "%s", as the prompts suggest', (name, phrase) => {
  expect(samples).toContainEqual([name, phrase]);
});
