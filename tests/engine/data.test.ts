import { expect, test } from 'vitest';
import { CHAPTER_MOVES, CHAPTER_SPECIES } from '../../src/engine/data/chapter';
import { ITEMS } from '../../src/engine/data/items';
import { LOCATIONS } from '../../src/engine/data/locations';
import { MOVE_IDS, MOVES } from '../../src/engine/data/moves';
import { effectiveness, minLevel, SPECIES, SPECIES_IDS } from '../../src/engine/data/species';
import { seededRng } from '../../src/engine/rng';
import { createPokemon } from '../../src/engine/rules/pokemon';

const OPPOSITE = { NORTH: 'SOUTH', SOUTH: 'NORTH', EAST: 'WEST', WEST: 'EAST', UP: 'DOWN', DOWN: 'UP' } as const;

test('every link on the map is two-way', () => {
  for (const [id, location] of Object.entries(LOCATIONS)) {
    expect(location.exits.length).toBeGreaterThan(0);
    for (const { to, direction } of location.exits) {
      expect(LOCATIONS[to].exits).toContainEqual(expect.objectContaining({ to: id, direction: OPPOSITE[direction] }));
    }
    // One way out in each direction, so that saying "north" is always clear.
    expect(new Set(location.exits.map(({ direction }) => direction)).size).toBe(location.exits.length);
  }
});

test('the road runs from Pallet Town to Route 25', () => {
  const exits = Object.fromEntries(
    Object.entries(LOCATIONS).map(([id, { exits }]) => [id, exits.map(({ to, direction }) => `${direction} ${to}`)]),
  );
  expect(exits).toEqual({
    PALLET_TOWN: ['NORTH ROUTE_1'],
    ROUTE_1: ['SOUTH PALLET_TOWN', 'NORTH VIRIDIAN_CITY'],
    VIRIDIAN_CITY: ['SOUTH ROUTE_1', 'WEST ROUTE_22', 'NORTH ROUTE_2'],
    ROUTE_22: ['EAST VIRIDIAN_CITY'],
    ROUTE_2: ['SOUTH VIRIDIAN_CITY', 'NORTH VIRIDIAN_FOREST'],
    VIRIDIAN_FOREST: ['SOUTH ROUTE_2', 'NORTH PEWTER_CITY'],
    PEWTER_CITY: ['SOUTH VIRIDIAN_FOREST', 'EAST ROUTE_3'],
    ROUTE_3: ['WEST PEWTER_CITY', 'NORTH MT_MOON'],
    MT_MOON: ['SOUTH ROUTE_3', 'DOWN LOWER_CAVE'],
    LOWER_CAVE: ['UP MT_MOON', 'EAST ROUTE_4'],
    ROUTE_4: ['WEST LOWER_CAVE', 'EAST CERULEAN_CITY'],
    CERULEAN_CITY: ['WEST ROUTE_4', 'NORTH ROUTE_24'],
    ROUTE_24: ['SOUTH CERULEAN_CITY', 'EAST ROUTE_25'],
    ROUTE_25: ['WEST ROUTE_24'],
  });
});

const BY_THE_SEA = { ODDISH: 25, WEEDLE: 20, CATERPIE: 20, PIDGEY: 15, ABRA: 15, KAKUNA: 4, METAPOD: 1 };

test('each area has the Pokémon it has in FireRed', () => {
  const areas = Object.entries(LOCATIONS).flatMap(([id, place]) =>
    place.kind === 'route' ? [[id, { wild: place.wild, lowestLevel: place.lowestLevel }]] : [],
  );
  expect(Object.fromEntries(areas)).toEqual({
    ROUTE_1: { wild: { PIDGEY: 50, RATTATA: 50 }, lowestLevel: 2 },
    ROUTE_22: { wild: { MANKEY: 45, RATTATA: 45, SPEAROW: 10 }, lowestLevel: 2 },
    ROUTE_2: { wild: { PIDGEY: 45, RATTATA: 45, CATERPIE: 5, WEEDLE: 5 }, lowestLevel: 2 },
    VIRIDIAN_FOREST: { wild: { CATERPIE: 40, WEEDLE: 40, KAKUNA: 10, METAPOD: 5, PIKACHU: 5 }, lowestLevel: 3 },
    ROUTE_3: {
      wild: { SPEAROW: 35, PIDGEY: 30, NIDORAN_M: 14, MANKEY: 10, JIGGLYPUFF: 10, NIDORAN_F: 1 },
      lowestLevel: 3,
    },
    MT_MOON: { wild: { ZUBAT: 69, GEODUDE: 25, PARAS: 5, CLEFAIRY: 1 }, lowestLevel: 7 },
    LOWER_CAVE: { wild: { ZUBAT: 49, GEODUDE: 30, PARAS: 15, CLEFAIRY: 6 }, lowestLevel: 8 },
    ROUTE_4: { wild: { SPEAROW: 35, RATTATA: 35, EKANS: 25, MANKEY: 5 }, lowestLevel: 6 },
    ROUTE_24: { wild: BY_THE_SEA, lowestLevel: 7 },
    ROUTE_25: { wild: BY_THE_SEA, lowestLevel: 8 },
  });
});

test('growl lowers the attack of the opponent', () => {
  expect(MOVES.GROWL.stages).toEqual({ target: 'opponent', atk: -1 });
});

test('razor leaf is a damaging move', () => {
  expect(MOVES.RAZOR_LEAF.category).toBe('PHYSICAL');
});

test('evolved species have a minimum level', () => {
  expect(minLevel('BULBASAUR')).toBe(1);
  expect(minLevel('IVYSAUR')).toBe(16);
  expect(minLevel('CHARMELEON')).toBe(16);
  expect(minLevel('CHARIZARD')).toBe(36);
});

test('effectiveness multiplies over both types', () => {
  expect(effectiveness('THUNDER_SHOCK', 'SQUIRTLE')).toBe(2);
  expect(effectiveness('VINE_WHIP', 'CHARIZARD')).toBe(0.25);
});

test('there are 151 species, numbered in order', () => {
  expect(SPECIES_IDS.map((id) => SPECIES[id].number)).toEqual(Array.from({ length: 151 }, (_, i) => i + 1));
});

test("FireRed's values are used", () => {
  expect(SPECIES.BULBASAUR.learnSet.slice(0, 7).map(({ level, move }) => `${level} ${move}`)).toEqual([
    '1 TACKLE',
    '4 GROWL',
    '7 LEECH_SEED',
    '10 VINE_WHIP',
    '15 POISON_POWDER',
    '15 SLEEP_POWDER',
    '20 RAZOR_LEAF',
  ]);
  expect(SPECIES.CHARMANDER.learnSet).toContainEqual({ level: 7, move: 'EMBER' });
  expect(SPECIES.SQUIRTLE.learnSet).toContainEqual({ level: 7, move: 'BUBBLE' });
  expect(SPECIES.CLEFAIRY.types).toEqual(['NORMAL']);
  expect(SPECIES.PIKACHU.base).toMatchObject({ def: 30, spdef: 40 });
  expect(MOVES.VINE_WHIP).toMatchObject({ power: 35, pp: 10 });
  expect(MOVES.TACKLE).toMatchObject({ power: 35, accuracy: 95, pp: 35 });
  expect(MOVES.LOW_KICK.power).toBe('weight');
  expect(MOVES.STRING_SHOT.stages).toEqual({ target: 'opponent', speed: -1 });
  expect(MOVES.GROWTH.stages).toEqual({ target: 'self', spatk: 1 });
  expect(MOVES.AERIAL_ACE.accuracy).toBeNull();
  expect(MOVES.QUICK_ATTACK.priority).toBe(1);
  expect(MOVES.FURY_ATTACK.hits).toEqual([2, 5]);
  expect(MOVES.EMBER.inflicts).toEqual({ status: 'BURN', chance: 10 });
  expect(MOVES.BUBBLE.stages).toEqual({ target: 'opponent', chance: 10, speed: -1 });
  expect(MOVES.METAL_CLAW.stages).toEqual({ target: 'self', chance: 10, atk: 1 });
  expect(MOVES.BITE.flinch).toBe(30);
  expect(MOVES.KARATE_CHOP.highCritical).toBe(true);
});

test('species evolve at the right levels, and only by level', () => {
  expect(SPECIES.CATERPIE.evolves).toEqual({ level: 7, into: 'METAPOD' });
  expect(SPECIES.METAPOD.evolves).toEqual({ level: 10, into: 'BUTTERFREE' });
  expect(SPECIES.PIDGEY.evolves).toEqual({ level: 18, into: 'PIDGEOTTO' });
  expect(SPECIES.RATTATA.evolves).toEqual({ level: 20, into: 'RATICATE' });
  expect(SPECIES.MANKEY.evolves).toEqual({ level: 28, into: 'PRIMEAPE' });
  for (const id of ['PIKACHU', 'EEVEE', 'KADABRA', 'HAUNTER'] as const) expect(SPECIES[id].evolves).toBeUndefined();
});

test('moves that early Pokémon need are all there', () => {
  const needed = `EMBER BUBBLE WATER_GUN METAL_CLAW WITHDRAW SAND_ATTACK GUST QUICK_ATTACK HYPER_FANG PECK LEER
    FURY_ATTACK LOW_KICK KARATE_CHOP CONFUSION STUN_SPORE SUPERSONIC POISON_STING STRING_SHOT HARDEN THUNDER_WAVE
    DEFENSE_CURL ROCK_THROW ROCK_TOMB SCREECH BITE ABSORB LEECH_LIFE RECOVER TELEPORT SELF_DESTRUCT EXPLOSION
    RAPID_SPIN WATER_PULSE`.split(/\s+/);
  expect(MOVE_IDS).toEqual(expect.arrayContaining(needed));
});

test('everything a version 1 game could hold still exists', () => {
  expect(SPECIES_IDS).toEqual(
    expect.arrayContaining(
      'BULBASAUR IVYSAUR VENUSAUR CHARMANDER CHARMELEON CHARIZARD SQUIRTLE WARTORTLE BLASTOISE PIDGEY RATTATA PIKACHU EEVEE'.split(
        ' ',
      ),
    ),
  );
  expect(MOVE_IDS).toEqual(
    expect.arrayContaining(
      'GROWL TACKLE SCRATCH TAIL_WHIP THUNDER_SHOCK LEECH_SEED VINE_WHIP POISON_POWDER SLEEP_POWDER GROWTH RAZOR_LEAF SOLAR_BEAM STRUGGLE'.split(
        ' ',
      ),
    ),
  );
});

test('names are words that can be said', () => {
  expect(SPECIES.NIDORAN_F.name).toBe('nidoran girl');
  for (const { name } of [...Object.values(SPECIES), ...Object.values(MOVES)])
    expect(name).toMatch(/^[a-z]+( [a-z]+)*$/);
});

test('item names are speakable words', () => {
  expect(ITEMS.SUPER_POTION.name).toBe('super potion');
  expect(ITEMS.FULL_HEAL.name).toBe('full heal');
});

test('the chapter holds every Pokémon the player can own, and nothing else', () => {
  expect(CHAPTER_SPECIES).toEqual(
    `BULBASAUR IVYSAUR VENUSAUR CHARMANDER CHARMELEON CHARIZARD SQUIRTLE WARTORTLE BLASTOISE CATERPIE METAPOD
    BUTTERFREE WEEDLE KAKUNA BEEDRILL PIDGEY PIDGEOTTO PIDGEOT RATTATA RATICATE SPEAROW FEAROW EKANS ARBOK PIKACHU
    NIDORAN_F NIDORINA NIDOQUEEN NIDORAN_M NIDORINO NIDOKING CLEFAIRY CLEFABLE JIGGLYPUFF WIGGLYTUFF ZUBAT GOLBAT
    ODDISH GLOOM PARAS PARASECT MANKEY PRIMEAPE ABRA KADABRA GEODUDE GRAVELER EEVEE`.split(/\s+/),
  );
  expect(CHAPTER_MOVES).toContain('TELEPORT');
  expect(CHAPTER_MOVES).not.toContain('ROCK_TOMB');
  expect(CHAPTER_MOVES).not.toContain('STRUGGLE');
  expect(new Set(CHAPTER_MOVES).size).toBe(CHAPTER_MOVES.length);
});

test('every chapter Pokémon has a move at every level from 1 to 100', () => {
  for (const species of CHAPTER_SPECIES) {
    for (let level = 1; level <= 100; level++) {
      expect(createPokemon(species, level, seededRng(level)).moves.length, `${species} ${level}`).toBeGreaterThan(0);
    }
  }
});

test("experience is FireRed's, not today's", () => {
  const given = (['PIDGEY', 'RATTATA', 'CATERPIE', 'MANKEY', 'ONIX', 'PIKACHU', 'MEW'] as const).map(
    (id) => SPECIES[id].baseExp,
  );
  expect(given).toEqual([55, 57, 53, 74, 108, 82, 64]);
});

test('draining, healing, fleeing and exploding moves keep their FireRed values', () => {
  expect(MOVES.LEECH_LIFE).toMatchObject({ power: 20, pp: 15, drains: 50 });
  expect(MOVES.RECOVER).toMatchObject({ category: 'STATUS', pp: 20, heals: 50 });
  expect(MOVES.TELEPORT).toMatchObject({ category: 'STATUS', flees: true });
  expect(MOVES.SELF_DESTRUCT).toMatchObject({ power: 200, faints: true });
  expect(MOVES.RAPID_SPIN).toMatchObject({ power: 20 });
  expect(MOVES.RAPID_SPIN).not.toHaveProperty('stages');
  expect(MOVES.WATER_PULSE).toMatchObject({ power: 60, inflicts: { status: 'CONFUSION', chance: 20 } });
});

test('four Pokémon evolve with a moon stone', () => {
  const evolving = SPECIES_IDS.flatMap((id) => (SPECIES[id].moonStone ? [`${id} ${SPECIES[id].moonStone}`] : []));
  expect(evolving).toEqual(['NIDORINA NIDOQUEEN', 'NIDORINO NIDOKING', 'CLEFAIRY CLEFABLE', 'JIGGLYPUFF WIGGLYTUFF']);
});
