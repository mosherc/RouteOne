export const ITEM_IDS = [
  'POTION',
  'SUPER_POTION',
  'HYPER_POTION',
  'MAX_POTION',
  'FULL_RESTORE',
  'FULL_HEAL',
  'POKEBALL',
  'GREAT_BALL',
  'ULTRA_BALL',
  'MASTER_BALL',
  'MOON_STONE',
] as const;
export type ItemId = (typeof ITEM_IDS)[number];

/** Kept apart from the bag, as nothing can be done with them yet. */
export const FOSSIL_IDS = ['DOME', 'HELIX'] as const;
export type FossilId = (typeof FOSSIL_IDS)[number];

/** Without a price, it can't be bought. */
export type Item = { name: string; price?: number } & (
  | { kind: 'medicine'; hp: number; curesStatus: boolean }
  | { kind: 'ball'; catchRate: number }
  | { kind: 'stone' }
);

export const ITEMS: Record<ItemId, Item> = {
  POTION: { name: 'potion', price: 200, kind: 'medicine', hp: 20, curesStatus: false },
  SUPER_POTION: { name: 'super potion', price: 700, kind: 'medicine', hp: 50, curesStatus: false },
  HYPER_POTION: { name: 'hyper potion', price: 1500, kind: 'medicine', hp: 200, curesStatus: false },
  MAX_POTION: { name: 'max potion', price: 2500, kind: 'medicine', hp: 9999, curesStatus: false },
  FULL_RESTORE: { name: 'full restore', price: 3000, kind: 'medicine', hp: 9999, curesStatus: true },
  FULL_HEAL: { name: 'full heal', price: 600, kind: 'medicine', hp: 0, curesStatus: true },
  POKEBALL: { name: 'pokéball', price: 200, kind: 'ball', catchRate: 1 },
  GREAT_BALL: { name: 'great ball', price: 600, kind: 'ball', catchRate: 1.5 },
  ULTRA_BALL: { name: 'ultra ball', price: 1200, kind: 'ball', catchRate: 2 },
  MASTER_BALL: { name: 'master ball', price: 999999, kind: 'ball', catchRate: 255 },
  MOON_STONE: { name: 'moon stone', kind: 'stone' },
};
