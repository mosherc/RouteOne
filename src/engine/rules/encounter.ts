import { LOCATIONS, type LocationId } from '../data/locations';
import { minLevel, SPECIES_IDS, type SpeciesId } from '../data/species';
import type { Rng } from '../rng';
import { createPokemon, type Pokemon } from './pokemon';

export type TravelEvent = 'trainer' | 'wild' | 'item' | null;

const NOTHING_HAPPENS = 0.4;
const MIN_LEVEL = 2;
const MAX_LEVEL = 100;

function levelBetween(low: number, high: number, rng: Rng): number {
  const clamp = (level: number) => Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.floor(level)));
  return rng.int(clamp(low), clamp(high));
}

function partyLevels(party: readonly Pokemon[]) {
  const levels = party.map((p) => p.level).sort((a, b) => a - b);
  return {
    min: levels[0] ?? MIN_LEVEL,
    median: levels[Math.floor(levels.length / 2)] ?? MIN_LEVEL,
    max: levels.at(-1) ?? MIN_LEVEL,
  };
}

export function wildEncounter(location: LocationId, party: readonly Pokemon[], rng: Rng): Pokemon {
  const place = LOCATIONS[location];
  if (place.kind !== 'route') throw new Error(`No wild Pokémon in ${location}`);

  const chances = Object.entries(place.wild) as [SpeciesId, number][];
  let roll = rng.next() * chances.reduce((total, [, chance]) => total + chance, 0);
  const found = chances.find(([, chance]) => {
    roll -= chance;
    return roll < 0;
  });
  if (!found) throw new Error(`${location} has no wild Pokémon listed`);

  const { min, median } = partyLevels(party);
  return createPokemon(found[0], levelBetween(min * 0.67, median * 1.1, rng), rng);
}

export function trainerParty(party: readonly Pokemon[], rng: Rng): Pokemon[] {
  const { median, max } = partyLevels(party);
  return Array.from({ length: rng.int(1, party.length) }, () => {
    const level = levelBetween(median * 0.75, max * 1.2, rng);
    const species = rng.pick(SPECIES_IDS.filter((id) => minLevel(id) <= level));
    return createPokemon(species, level, rng);
  });
}

export function travelEvent(location: LocationId, rng: Rng): TravelEvent {
  const place = LOCATIONS[location];
  if (place.kind !== 'route' || rng.next() < NOTHING_HAPPENS) return null;
  const roll = rng.next() * (place.trainers + place.grass + place.items.length);
  if (roll < place.trainers) return 'trainer';
  return roll < place.trainers + place.grass ? 'wild' : 'item';
}
