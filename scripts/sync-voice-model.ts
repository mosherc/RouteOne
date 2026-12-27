/**
 * Brings the voice model's Pokémon, moves and places up to date with the engine.
 * Entries that are already there keep their spoken names and synonyms, which are written by hand.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { CHAPTER_MOVES, CHAPTER_SPECIES } from '../src/engine/data/chapter';
import { LOCATION_IDS, LOCATIONS } from '../src/engine/data/locations';
import { MOVES } from '../src/engine/data/moves';
import { SPECIES } from '../src/engine/data/species';

const MODEL = new URL('../skill-package/interactionModels/custom/en-US.json', import.meta.url);

interface Value {
  id: string;
  name: { value: string; synonyms?: string[] };
}
interface Model {
  interactionModel: { languageModel: { types: { name: string; values: Value[] }[] } };
}

const wanted: Record<string, [id: string, name: string][]> = {
  Pokemon: CHAPTER_SPECIES.map((id) => [id, SPECIES[id].name]),
  Move: CHAPTER_MOVES.map((id) => [id, MOVES[id].name]),
  Location: LOCATION_IDS.map((id) => [id, LOCATIONS[id].name]),
};

const model: Model = JSON.parse(await readFile(MODEL, 'utf8'));
for (const type of model.interactionModel.languageModel.types) {
  const entries = wanted[type.name];
  if (!entries) continue;
  const known = new Map(type.values.map((value) => [value.id, value]));
  type.values = entries.map(([id, value]) => known.get(id) ?? { id, name: { value } });
}
await writeFile(MODEL, JSON.stringify(model, null, 2));
