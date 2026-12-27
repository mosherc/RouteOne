import { LOCATIONS, type Location, type LocationId } from '../data/locations';
import { MOVES } from '../data/moves';
import { minLevel, SPECIES, type SpeciesId } from '../data/species';
import type { Rng } from '../rng';
import { createPokemon, type Pokemon } from './pokemon';

export type TravelEvent = 'trainer' | 'wild' | 'item' | null;

const NOTHING_HAPPENS = 0.4;
const MAX_LEVEL = 100;

function levelBetween(low: number, high: number, lowest: number, rng: Rng): number {
  const clamp = (level: number) => Math.min(MAX_LEVEL, Math.max(lowest, Math.floor(level)));
  return rng.int(clamp(low), clamp(high));
}

function route(location: LocationId): Extract<Location, { kind: 'route' }> {
  const place = LOCATIONS[location];
  if (place.kind !== 'route') throw new Error(`Nobody battles in ${location}`);
  return place;
}

/** What a Pokémon has become by a level, if it was left to evolve. */
export function evolvedAt(species: SpeciesId, level: number): SpeciesId {
  const { evolves } = SPECIES[species];
  return evolves && level >= evolves.level ? evolvedAt(evolves.into, level) : species;
}

export function partyLevels(party: readonly Pokemon[]) {
  const levels = party.map((p) => p.level).sort((a, b) => a - b);
  return {
    min: levels[0] ?? 1,
    median: levels[Math.floor(levels.length / 2)] ?? 1,
    max: levels.at(-1) ?? 1,
  };
}

export function wildEncounter(location: LocationId, party: readonly Pokemon[], rng: Rng): Pokemon {
  const place = route(location);
  const chances = Object.entries(place.wild) as [SpeciesId, number][];
  let roll = rng.next() * chances.reduce((total, [, chance]) => total + chance, 0);
  const found = chances.find(([, chance]) => {
    roll -= chance;
    return roll < 0;
  });
  if (!found) throw new Error(`${location} has no wild Pokémon listed`);

  const { min, median } = partyLevels(party);
  const wild = createPokemon(found[0], levelBetween(min * 0.67, median * 1.1, place.lowestLevel, rng), rng);
  // Levels here can pass those of the original, where nothing wild explodes. It would cost a lone Pokémon the battle.
  return { ...wild, moves: wild.moves.filter(({ id }) => !MOVES[id].faints) };
}

/** A trainer's Pokémon, all of kinds found where they are met. Naming a species gives them just that one. */
export function trainerParty(location: LocationId, party: readonly Pokemon[], rng: Rng, only?: SpeciesId): Pokemon[] {
  const { wild, lowestLevel } = route(location);
  const { median, max } = partyLevels(party);
  return Array.from({ length: only ? 1 : rng.int(1, party.length) }, () => {
    const level = levelBetween(median * 0.75, max * 1.2, lowestLevel, rng);
    const local = (Object.keys(wild) as SpeciesId[]).filter((species) => minLevel(species) <= level);
    return createPokemon(evolvedAt(only ?? rng.pick(local), level), level, rng);
  });
}

export function travelEvent(location: LocationId, rng: Rng): TravelEvent {
  const place = LOCATIONS[location];
  if (place.kind !== 'route' || rng.next() < NOTHING_HAPPENS) return null;
  const roll = rng.next() * (place.trainers + place.grass + place.items.length);
  if (roll < place.trainers) return 'trainer';
  return roll < place.trainers + place.grass ? 'wild' : 'item';
}
