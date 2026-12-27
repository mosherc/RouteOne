import { ITEMS, type ItemId } from '../data/items';
import { SPECIES } from '../data/species';
import type { Rng } from '../rng';
import { maxHp, type Pokemon } from './pokemon';

export type Shakes = 0 | 1 | 2 | 3 | 4;

function statusBonus(pokemon: Pokemon): number {
  if (!pokemon.status) return 1;
  return pokemon.status.kind === 'SLEEP' || pokemon.status.kind === 'FREEZE' ? 2 : 1.5;
}

export function attemptCatch(target: Pokemon, ball: ItemId, rng: Rng): { caught: boolean; shakes: Shakes } {
  const item = ITEMS[ball];
  if (item.kind !== 'ball') throw new Error(`${ball} is not a ball`);

  const max = maxHp(target);
  const a =
    ((3 * max - 2 * target.hp) * SPECIES[target.species].catchRate * item.catchRate * statusBonus(target)) / (3 * max);
  if (a >= 255) return { caught: true, shakes: 4 };

  const b = Math.floor(1048560 / Math.floor(Math.sqrt(Math.floor(Math.sqrt(Math.floor(16711680 / a))))));
  for (const shakes of [0, 1, 2, 3] as const) {
    if (rng.int(0, 65535) >= b) return { caught: false, shakes };
  }
  return { caught: true, shakes: 4 };
}
