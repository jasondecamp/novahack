/**
 * What a kind of item is. Items are data, as creatures are: the engine has
 * code for each kind of effect, not for each item.
 */
export type ItemKind =
  | { class: 'weapon'; name: string; damage: readonly [number, number]; minDepth: number; weight: number }
  | { class: 'armour'; name: string; evasion: number; minDepth: number; weight: number }
  | { class: 'ink'; name: string; effect: InkEffect; minDepth: number; weight: number }
  | { class: 'page'; name: string; effect: PageEffect; minDepth: number; weight: number }
  | { class: 'tool'; name: string; digs: true; minDepth: number; weight: number };

export type ItemClass = ItemKind['class'];

/** What drinking an ink does. */
export type InkEffect = 'mend' | 'blot' | 'quicken' | 'vigour';
/** What reading a page does. */
export type PageEffect = 'contents' | 'pageBreak' | 'errata' | 'blank';

/**
 * The void's things are the furniture of the page and the book
 * (docs/PLAN.md, "Items belong to the written world"). Each is one row.
 */
export const itemKinds = {
  boneFolder: { class: 'weapon', name: 'bone folder', damage: [2, 5], minDepth: 1, weight: 5 },
  letterOpener: { class: 'weapon', name: 'letter opener', damage: [2, 7], minDepth: 1, weight: 5 },
  ruler: { class: 'weapon', name: 'ruler', damage: [3, 7], minDepth: 2, weight: 4 },
  paperweight: { class: 'weapon', name: 'paperweight', damage: [3, 9], minDepth: 3, weight: 3 },
  guillotineBlade: { class: 'weapon', name: 'guillotine blade', damage: [5, 11], minDepth: 5, weight: 2 },

  dustJacket: { class: 'armour', name: 'dust jacket', evasion: 1, minDepth: 1, weight: 5 },
  clothBinding: { class: 'armour', name: 'cloth binding', evasion: 2, minDepth: 1, weight: 4 },
  leatherBinding: { class: 'armour', name: 'leather binding', evasion: 3, minDepth: 3, weight: 3 },
  slipcase: { class: 'armour', name: 'slipcase', evasion: 4, minDepth: 5, weight: 2 },

  inkOfMending: { class: 'ink', name: 'ink of mending', effect: 'mend', minDepth: 1, weight: 8 },
  inkOfBlotting: { class: 'ink', name: 'ink of blotting', effect: 'blot', minDepth: 1, weight: 4 },
  inkOfQuickening: { class: 'ink', name: 'ink of quickening', effect: 'quicken', minDepth: 1, weight: 4 },
  inkOfVigour: { class: 'ink', name: 'ink of vigour', effect: 'vigour', minDepth: 2, weight: 2 },

  pageOfContents: { class: 'page', name: 'page of contents', effect: 'contents', minDepth: 1, weight: 5 },
  pageBreak: { class: 'page', name: 'page break', effect: 'pageBreak', minDepth: 1, weight: 4 },
  errata: { class: 'page', name: 'page of errata', effect: 'errata', minDepth: 1, weight: 3 },
  blankPage: { class: 'page', name: 'blank page', effect: 'blank', minDepth: 1, weight: 2 },

  eraser: { class: 'tool', name: 'eraser', digs: true, minDepth: 1, weight: 3 },
} as const satisfies Record<string, ItemKind>;

export type ItemId = keyof typeof itemKinds;

export const itemIds = Object.keys(itemKinds) as ItemId[];

export const itemKind = (id: ItemId): ItemKind => itemKinds[id];

/** How an unknown ink looks: a colour, dealt to the inks afresh by each seed. */
export const inkColours = ['sepia', 'violet', 'crimson', 'verdigris', 'indigo', 'oak-gall', 'lampblack', 'vermilion'] as const;

/** What an unread page is headed, dealt to the pages afresh by each seed. */
export const pageHeadings = [
  'ETAOIN SHRDLU', 'LOREM IPSUM', 'PILCROW', 'OCTOTHORPE', 'INTERROBANG', 'DINGBAT', 'QUOIN', 'MANICULE',
] as const;

/**
 * How good a piece of equipment is: a tier, not a number. 0 is common; the
 * tiers below it are things the worse for wear.
 */
export const tiers = {
  [-4]: 'disintegrating',
  [-3]: 'broken',
  [-2]: 'ragged',
  [-1]: 'worn',
  0: 'common',
  1: 'uncommon',
  2: 'rare',
  3: 'epic',
  4: 'legendary',
} as const;

export type Tier = keyof typeof tiers;

export const tierName = (tier: number): string => tiers[Math.max(-4, Math.min(4, Math.round(tier))) as Tier];

/** Whether the gods favour an item. The player isn't told. */
export type Blessing = 'blessed' | 'uncursed' | 'cursed';

/** One item: on the floor of a level, or carried. */
export type Item = {
  id: number;
  kind: ItemId;
  /** Its quality tier, for equipment; 0 for everything else. */
  tier: number;
  blessing: Blessing;
  /** Where it lies, while it lies on a level. */
  x: number;
  y: number;
};

/** An item the player carries, under the letter it was given when picked up. */
export type CarriedItem = Item & { letter: string };

/** The letters items are carried under, in the order they are given out. */
export const itemLetters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The character a view draws for an item lying on the floor, by its class. */
export const itemGlyphs: Record<ItemClass, string> = { weapon: ')', armour: '[', ink: '!', page: '?', tool: '(' };

/** What the player knows of the inks and pages: which looks belong to which, and which they have learned. */
export type Lore = {
  /** How each kind of ink or page looks before it is known. */
  looks: Partial<Record<ItemId, string>>;
  /** The kinds the player has identified. */
  known: Partial<Record<ItemId, boolean>>;
};

/**
 * What the player would call an item: its true name if they know it, and how
 * it looks if they don't. Equipment is always known, tier and all.
 */
export const describeItem = (item: Pick<Item, 'kind' | 'tier'>, lore: Lore): string => {
  const kind = itemKinds[item.kind];
  if (kind.class === 'weapon' || kind.class === 'armour') {
    return item.tier === 0 ? kind.name : `${tierName(item.tier)} ${kind.name}`;
  }
  if (kind.class === 'tool' || lore.known[item.kind] === true) return kind.name;
  const look = lore.looks[item.kind] ?? 'strange';
  return kind.class === 'ink' ? `vial of ${look} ink` : `page headed ${look}`;
};
