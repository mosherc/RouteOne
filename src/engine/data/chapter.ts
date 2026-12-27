import { LOCATIONS } from './locations';
import { MOVE_IDS, type MoveId } from './moves';
import { SPECIES, SPECIES_IDS, type SpeciesId } from './species';
import { RIVAL_STARTERS, STARTERS } from './starters';

/** Pokémon that only named trainers have. */
const TRAINERS_ONLY: SpeciesId[] = ['GEODUDE', 'SANDSHREW', 'ONIX'];

const found = Object.values(LOCATIONS).flatMap((place) =>
  place.kind === 'route' ? (Object.keys(place.wild) as SpeciesId[]) : [],
);
const chapter = new Set<SpeciesId>([...STARTERS, ...Object.values(RIVAL_STARTERS), ...found, ...TRAINERS_ONLY]);
for (const species of chapter) {
  const { evolves } = SPECIES[species];
  // A set also visits what is added along the way.
  if (evolves) chapter.add(evolves.into);
}

const moves = new Set<MoveId>(['ROCK_TOMB']);
for (const species of chapter) for (const { move } of SPECIES[species].learnSet) moves.add(move);

/** Everything that can turn up in the story so far. Alexa only listens for these, to hear them better. */
export const CHAPTER_SPECIES: SpeciesId[] = SPECIES_IDS.filter((id) => chapter.has(id));
export const CHAPTER_MOVES: MoveId[] = MOVE_IDS.filter((id) => moves.has(id));
