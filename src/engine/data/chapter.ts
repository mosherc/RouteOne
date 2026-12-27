import { LOCATIONS } from './locations';
import { MOVE_IDS, type MoveId } from './moves';
import { SPECIES, SPECIES_IDS, type SpeciesId } from './species';
import { RIVAL_STARTERS, STARTERS } from './starters';

const found = Object.values(LOCATIONS).flatMap((place) =>
  place.kind === 'route' ? (Object.keys(place.wild) as SpeciesId[]) : [],
);
const chapter = new Set<SpeciesId>([...STARTERS, ...Object.values(RIVAL_STARTERS), ...found]);
for (const species of chapter) {
  const { evolves, moonStone } = SPECIES[species];
  // A set also visits what is added along the way.
  if (evolves) chapter.add(evolves.into);
  if (moonStone) chapter.add(moonStone);
}

const moves = new Set<MoveId>();
for (const species of chapter) for (const { move } of SPECIES[species].learnSet) moves.add(move);

/** Everything the player can own or use in the story so far. Alexa only listens for these, to hear them better. */
export const CHAPTER_SPECIES: SpeciesId[] = SPECIES_IDS.filter((id) => chapter.has(id));
export const CHAPTER_MOVES: MoveId[] = MOVE_IDS.filter((id) => moves.has(id));
