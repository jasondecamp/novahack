/**
 * What a kind of item is. Items are data, as creatures are: the engine has
 * code for each kind of effect, not for each item.
 */
export type ItemKind = {
  name: string;
  /** What the player reads on inspecting one they know for what it is. */
  description: string;
  /** The first level it turns up on. */
  minDepth: number;
  /** How common it is among the kinds that can turn up. */
  weight: number;
} & (
  | { class: 'weapon'; damage: readonly [number, number] }
  | { class: 'armour'; evasion: number }
  | { class: 'ink'; effect: InkEffect }
  | { class: 'page'; effect: PageEffect }
  | { class: 'tool'; digs: true }
);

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
  boneFolder: { class: 'weapon', name: 'bone folder', description: 'A flat blade of polished bone for creasing paper. It will crease other things.', damage: [2, 5], minDepth: 1, weight: 5 },
  letterOpener: { class: 'weapon', name: 'letter opener', description: 'Slim, pointed, and sharper than its job ever needed.', damage: [2, 7], minDepth: 1, weight: 5 },
  ruler: { class: 'weapon', name: 'ruler', description: 'A length of hardwood with a brass edge. Rules were made to be enforced.', damage: [3, 7], minDepth: 2, weight: 4 },
  paperweight: { class: 'weapon', name: 'paperweight', description: 'A lump of glass with something caught inside. Heavy enough to settle an argument.', damage: [3, 9], minDepth: 3, weight: 3 },
  guillotineBlade: { class: 'weapon', name: 'guillotine blade', description: 'The blade of a paper cutter, unbolted from its bed. It was built to go through a ream at a stroke.', damage: [5, 11], minDepth: 5, weight: 2 },

  dustJacket: { class: 'armour', name: 'dust jacket', description: 'A paper wrapper. It keeps off dust, and not much else.', evasion: 1, minDepth: 1, weight: 5 },
  clothBinding: { class: 'armour', name: 'cloth binding', description: 'Stiffened cloth over board. Better than nothing between you and a blow.', evasion: 2, minDepth: 1, weight: 4 },
  leatherBinding: { class: 'armour', name: 'leather binding', description: 'Tooled leather, thick and supple. It has outlasted several owners.', evasion: 3, minDepth: 3, weight: 3 },
  slipcase: { class: 'armour', name: 'slipcase', description: 'A rigid case made to keep a whole volume from harm.', evasion: 4, minDepth: 5, weight: 2 },

  inkOfMending: { class: 'ink', name: 'ink of mending', description: 'It closes wounds as it would close a tear in a page.', effect: 'mend', minDepth: 1, weight: 8 },
  inkOfBlotting: { class: 'ink', name: 'ink of blotting', description: 'Sour, staining stuff. It hurts to drink, though it has never killed anyone.', effect: 'blot', minDepth: 1, weight: 4 },
  inkOfQuickening: { class: 'ink', name: 'ink of quickening', description: 'It makes everything else seem to slow down for a while.', effect: 'quicken', minDepth: 1, weight: 4 },
  inkOfVigour: { class: 'ink', name: 'ink of vigour', description: 'It leaves whoever drinks it a little more substantial than before.', effect: 'vigour', minDepth: 2, weight: 2 },

  pageOfContents: { class: 'page', name: 'page of contents', description: 'It lists everything on the level and where to find it.', effect: 'contents', minDepth: 1, weight: 5 },
  pageBreak: { class: 'page', name: 'page break', description: 'Whatever comes after it starts somewhere else. So does whoever reads it.', effect: 'pageBreak', minDepth: 1, weight: 4 },
  errata: { class: 'page', name: 'page of errata', description: 'A slip of corrections. It puts right what is wrong with the things its reader is using.', effect: 'errata', minDepth: 1, weight: 3 },
  blankPage: { class: 'page', name: 'blank page', description: 'There is nothing on it.', effect: 'blank', minDepth: 1, weight: 2 },

  eraser: { class: 'tool', name: 'eraser', description: 'It rubs out walls. Carry it, then hold Shift and a direction, or use it and choose one. Three turns a wall.', digs: true, minDepth: 1, weight: 3 },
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
