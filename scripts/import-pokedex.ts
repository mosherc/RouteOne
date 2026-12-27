/**
 * Writes the Pokédex and move data from PokeAPI's tables, with the values that FireRed used.
 * The result is checked in, so this only needs running to change what is imported.
 */
import { writeFile } from 'node:fs/promises';

const COMMIT = 'acf7a9d3a061c6865648e8dc6ce970ae664962fc';
const SOURCE = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${COMMIT}/data/v2/csv`;
const OUTPUT = new URL('../src/engine/data/generated/', import.meta.url);

const LAST_SPECIES = 151;
const GENERATION = 3;
const VERSION_GROUP = 'firered-leafgreen';
const LEVEL_UP = '1';
const SELF = '7';
const MOON_STONE = '81';

type Row = Record<string, string>;

async function table(name: string): Promise<Row[]> {
  const response = await fetch(`${SOURCE}/${name}.csv`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  // None of the tables used here contain quoted fields.
  const [header = '', ...lines] = (await response.text()).trim().split(/\r?\n/);
  const columns = header.split(',');
  return lines.map((line) => Object.fromEntries(line.split(',').map((value, i) => [columns[i], value])));
}

const NAMES = [
  ...['pokemon', 'pokemon_species', 'pokemon_stats', 'pokemon_stats_past', 'pokemon_types', 'pokemon_types_past'],
  ...['pokemon_moves', 'pokemon_evolution', 'types', 'version_groups'],
  ...['moves', 'move_changelog', 'move_meta', 'move_meta_stat_changes'],
] as const;
const tables = Object.fromEntries(
  await Promise.all(NAMES.map(async (name) => [name, await table(name)] as const)),
) as Record<(typeof NAMES)[number], Row[]>;

const where = (name: (typeof NAMES)[number], column: string, value: string) =>
  tables[name].filter((row) => row[column] === value);
const one = (name: (typeof NAMES)[number], column: string, value: string): Row => {
  const [row] = where(name, column, value);
  if (!row) throw new Error(`No ${name} with ${column} ${value}`);
  return row;
};
const id = (identifier = '') => identifier.toUpperCase().replaceAll('-', '_');
const typeOf = (typeId = '') => id(one('types', 'id', typeId).identifier);

const versionGroup = one('version_groups', 'identifier', VERSION_GROUP);
const orderOf = new Map(tables.version_groups.map((row) => [row.id, Number(row.order)]));

/** The rows for the earliest generation that still applied in FireRed, or none if nothing changed since. */
function past(rows: Row[]): Row[] {
  const generations = rows.map((row) => Number(row.generation_id)).filter((generation) => generation >= GENERATION);
  return rows.filter((row) => Number(row.generation_id) === Math.min(...generations));
}

// ---- Moves

const STAT_IDS: Record<string, string> = {
  2: 'atk',
  3: 'def',
  4: 'spatk',
  5: 'spdef',
  6: 'speed',
  7: 'acc',
  8: 'evasion',
};
const AILMENTS: Record<string, string> = {
  1: 'PARALYZE',
  2: 'SLEEP',
  3: 'FREEZE',
  4: 'BURN',
  5: 'POISON',
  6: 'CONFUSION',
};
const LEECH_SEED_EFFECT = '85';
const WEIGHT_EFFECT = '197';
const EXPLODE_EFFECT = '8';
const TELEPORT_EFFECT = '154';

/** The effects that a Move's fields describe completely. Moves with any other effect are left out. */
const SUPPORTED_EFFECTS = new Set(
  [
    ...[1, 2, 3, 5, 6, 7, 11, 12, 14, 17, 18, 19, 20, 21, 24, 25, 30, 32, 44, 45, 50, 51, 52, 53, 55, 59, 60, 61, 63],
    ...[67, 68, 69, 70, 71, 73, 74, 77, 78, 79, 85, 104, 109, 126, 140, 141, 147, 148, 150, 151, 153, 157, 168, 187],
    ...[197, 206, 207, 208, 212, 213, 261],
    // Draining, healing, exploding and teleporting.
    ...[4, 8, 33, 154],
    // Solar Beam, without the turn it spends charging.
    152,
    // Rapid Spin, which has nothing to spin away from yet.
    130,
  ].map(String),
);

/** Changes since FireRed that the tables don't record. */
const FIRERED_EFFECTS: Record<string, { stages?: Record<string, number>; flinch?: number }> = {
  growth: { stages: { spatk: 1 } },
  'string-shot': { stages: { speed: -1 } },
  'sweet-scent': { stages: { evasion: -1 } },
  minimize: { stages: { evasion: 1 } },
  acid: { stages: { def: -1 } },
  crunch: { stages: { spdef: -1 } },
  waterfall: { flinch: 0 },
  'rapid-spin': { stages: {} },
};

function importMove(current: Row): object | null {
  const later = where('move_changelog', 'move_id', current.id ?? '')
    .filter((row) => (orderOf.get(row.changed_in_version_group_id) ?? 0) > Number(versionGroup.order))
    .sort(
      (a, b) => (orderOf.get(a.changed_in_version_group_id) ?? 0) - (orderOf.get(b.changed_in_version_group_id) ?? 0),
    );
  // Each entry holds the values from before that change, so the first one after FireRed has FireRed's.
  const field = (name: string) => later.find((row) => row[name])?.[name] ?? current[name] ?? '';
  if (!SUPPORTED_EFFECTS.has(field('effect_id'))) return null;

  const meta = one('move_meta', 'move_id', current.id ?? '');
  const override = FIRERED_EFFECTS[current.identifier ?? ''] ?? {};
  const damages = current.damage_class_id !== '1';
  const changedChance = later.find((row) => row.effect_chance)?.effect_chance;
  const chance = (usual = '') => (damages ? { chance: Number(changedChance ?? usual) } : {});

  const stages =
    override.stages ??
    Object.fromEntries(
      where('move_meta_stat_changes', 'move_id', current.id ?? '').map((row) => [
        STAT_IDS[row.stat_id ?? ''],
        Number(row.change),
      ]),
    );
  const raisesOwn = current.target_id === SELF || meta.meta_category_id === '7';
  const ailment = AILMENTS[meta.meta_ailment_id ?? ''];
  const flinch = override.flinch ?? Number(meta.flinch_chance);
  return {
    name: current.identifier?.replaceAll('-', ' '),
    type: typeOf(field('type_id')),
    category: ['STATUS', 'PHYSICAL', 'SPECIAL'][Number(current.damage_class_id) - 1],
    power: field('effect_id') === WEIGHT_EFFECT ? 'weight' : Number(field('power')),
    accuracy: field('accuracy') ? Number(field('accuracy')) : null,
    pp: Number(field('pp')),
    ...(field('priority') === '0' ? {} : { priority: Number(field('priority')) }),
    ...(meta.min_hits ? { hits: [Number(meta.min_hits), Number(meta.max_hits)] } : {}),
    ...(Number(meta.crit_rate) > 0 ? { highCritical: true } : {}),
    ...(flinch > 0 ? { flinch } : {}),
    ...(Object.keys(stages).length > 0
      ? { stages: { target: raisesOwn ? 'self' : 'opponent', ...chance(meta.stat_chance), ...stages } }
      : {}),
    ...(ailment ? { inflicts: { status: ailment, ...chance(meta.ailment_chance) } } : {}),
    ...(field('effect_id') === LEECH_SEED_EFFECT ? { seeds: true } : {}),
    ...(Number(meta.drain) > 0 ? { drains: Number(meta.drain) } : {}),
    ...(Number(meta.healing) > 0 ? { heals: Number(meta.healing) } : {}),
    ...(field('effect_id') === EXPLODE_EFFECT ? { faints: true } : {}),
    ...(field('effect_id') === TELEPORT_EFFECT ? { flees: true } : {}),
  };
}

const levelUpMoves = tables.pokemon_moves.filter(
  (row) =>
    row.version_group_id === versionGroup.id &&
    row.pokemon_move_method_id === LEVEL_UP &&
    Number(row.pokemon_id) <= LAST_SPECIES,
);
const moves = new Map<string, object>();
const skipped: string[] = [];
/** Moves that only gym leaders use. */
const EXTRA_MOVES = ['rock-tomb', 'water-pulse'];
for (const row of tables.moves) {
  const learned = levelUpMoves.some((entry) => entry.move_id === row.id);
  if (!learned && !EXTRA_MOVES.includes(row.identifier ?? '')) continue;
  const move = importMove(row);
  if (move) moves.set(row.id ?? '', move);
  else skipped.push(row.identifier ?? '');
}
const moveId = (key = '') => id(one('moves', 'id', key).identifier);

// ---- Species

/** Experience each species gave in FireRed, in Pokédex order. PokeAPI only has today's. */
// biome-ignore format: rows of 25 are easier to count
const FIRERED_EXPERIENCE = [
  64, 141, 208, 65, 142, 209, 66, 143, 210, 53, 72, 160, 52, 71, 159, 55, 113, 172, 57, 116, 58, 162, 62, 147, 82,
  122, 93, 163, 59, 117, 194, 60, 118, 195, 68, 129, 63, 178, 76, 109, 54, 171, 78, 132, 184, 70, 128, 75, 138, 81,
  153, 69, 148, 80, 174, 74, 149, 91, 213, 77, 131, 185, 73, 145, 186, 88, 146, 193, 84, 151, 191, 105, 205, 86, 134,
  177, 152, 192, 99, 164, 89, 161, 94, 96, 158, 100, 176, 90, 157, 97, 203, 95, 126, 190, 108, 102, 165, 115, 206, 103,
  150, 98, 212, 87, 124, 139, 140, 127, 114, 173, 135, 204, 255, 166, 175, 83, 155, 111, 170, 106, 207, 136, 187, 137, 156,
  167, 200, 211, 20, 214, 219, 61, 92, 196, 197, 198, 130, 120, 199, 119, 201, 202, 154, 215, 216, 217, 67, 144, 218, 220,
  64,
];

const SPOKEN_NAMES: Record<string, string> = { 'nidoran-f': 'nidoran girl', 'nidoran-m': 'nidoran boy' };
const STATS = { hp: '1', atk: '2', def: '3', spatk: '4', spdef: '5', speed: '6' };

function evolution(key: string) {
  for (const next of where('pokemon_species', 'evolves_from_species_id', key)) {
    if (Number(next.id) > LAST_SPECIES) continue;
    const byLevel = where('pokemon_evolution', 'evolved_species_id', next.id ?? '').find(
      (row) => row.evolution_trigger_id === '1' && row.minimum_level && !row.region_id && !row.time_of_day,
    );
    if (byLevel) return { evolves: { level: Number(byLevel.minimum_level), into: id(next.identifier) } };
  }
  return {};
}

function importSpecies(row: Row): object {
  const key = row.id ?? '';
  const pokemon = one('pokemon', 'id', key);
  const stats = where('pokemon_stats', 'pokemon_id', key);
  const oldTypes = past(where('pokemon_types_past', 'pokemon_id', key));
  const types = oldTypes.length > 0 ? oldTypes : where('pokemon_types', 'pokemon_id', key);
  const base = Object.entries(STATS).map(([name, statId]) => {
    const [old] = past(where('pokemon_stats_past', 'pokemon_id', key).filter((stat) => stat.stat_id === statId));
    return [name, Number((old ?? stats.find((stat) => stat.stat_id === statId))?.base_stat)];
  });
  return {
    name: SPOKEN_NAMES[row.identifier ?? ''] ?? row.identifier?.replaceAll('-', ' '),
    number: Number(key),
    weight: Number(pokemon.weight) / 10,
    base: Object.fromEntries(base),
    baseExp: FIRERED_EXPERIENCE[Number(key) - 1],
    types: types.sort((a, b) => Number(a.slot) - Number(b.slot)).map((type) => typeOf(type.type_id)),
    catchRate: Number(row.capture_rate),
    ...evolution(key),
    ...moonStone(key),
    learnSet: levelUpMoves
      .filter((learned) => learned.pokemon_id === key && moves.has(learned.move_id ?? ''))
      .sort((a, b) => Number(a.level) - Number(b.level) || Number(a.order) - Number(b.order))
      .map((learned) => ({ level: Number(learned.level), move: moveId(learned.move_id) })),
  };
}

/** What a Moon Stone turns it into. */
function moonStone(key: string) {
  const next = where('pokemon_species', 'evolves_from_species_id', key).find((row) =>
    where('pokemon_evolution', 'evolved_species_id', row.id ?? '').some((how) => how.trigger_item_id === MOON_STONE),
  );
  return next ? { moonStone: id(next.identifier) } : {};
}

const speciesRows = tables.pokemon_species.filter((row) => Number(row.id) <= LAST_SPECIES);

// ---- Output

const HEADER = '// Written by scripts/import-pokedex.ts from PokeAPI. Change the script, not this file.\n';
const entries = (pairs: (readonly [string, object])[]) =>
  pairs.map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`).join('\n');
const quoted = (ids: string[]) => ids.map((value) => `'${value}'`).join(', ');

const species = speciesRows.map((row) => [id(row.identifier), importSpecies(row)] as const);
await writeFile(
  new URL('species.ts', OUTPUT),
  `${HEADER}import type { Species } from '../species';

export const SPECIES_IDS = [${quoted(species.map(([key]) => key))}] as const;

export const SPECIES: Record<(typeof SPECIES_IDS)[number], Species> = {
${entries(species)}
};
`,
);

const imported = [...moves].map(([key, move]) => [moveId(key), move] as const);
await writeFile(
  new URL('moves.ts', OUTPUT),
  `${HEADER}import type { Move } from '../moves';

export const IMPORTED_MOVE_IDS = [${quoted(imported.map(([key]) => key))}] as const;

export const IMPORTED_MOVES: Record<(typeof IMPORTED_MOVE_IDS)[number], Move> = {
${entries(imported)}
};
`,
);
console.log(`${species.length} species and ${imported.length} moves imported. Left out: ${skipped.join(', ')}`);
