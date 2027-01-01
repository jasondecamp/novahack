import { creatureKind } from './creatures';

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
  /** How common it is among the kinds that can turn up. None, for one that is placed by hand. */
  weight: number;
  /** How heavy it is, in NetHack's units, where a dagger is 10 and a suit of plate 450. It decides how far it can be thrown. */
  mass: number;
  /** What it is made of, which is the colour it is drawn in. An ink is the colour this run deals it instead. */
  made: Material;
} & (
  | { class: 'weapon'; damage: readonly [number, number]; skill: 'blades' | 'blunt' }
  | { class: 'armour'; evasion: number }
  | { class: 'ink'; effect: InkEffect }
  | { class: 'page'; effect: PageEffect }
  /** `nutrition` is how much it feeds, and `turns` how long it takes to eat. Remains take theirs from the creature. */
  | { class: 'food'; nutrition: number; turns: number }
  | { class: 'tool'; digs: true }
  | { class: 'charge'; blast: readonly [number, number] }
  | { class: 'glyph' }
);

/** What a thing is made of, as far as its colour goes. */
export type Material = 'iron' | 'wood' | 'leather' | 'cloth' | 'glass' | 'paper' | 'powder' | 'gold' | 'food' | 'flesh';

export type ItemClass = ItemKind['class'];

/** What drinking an ink does. */
export type InkEffect = 'mend' | 'blot' | 'quicken' | 'vigour';
/** What reading a page does. */
export type PageEffect = 'mapping' | 'passage' | 'unbinding' | 'blank';

/**
 * The things of the void. Weapons, armour, and tools carry plain names until
 * each category has its own session (docs/PLAN.md, "The lists of things").
 * Each is one row.
 */
export const itemKinds = {
  dagger: { class: 'weapon', mass: 10, name: 'dagger', description: 'Short, pointed, and quick.', damage: [2, 5], skill: 'blades', made: 'iron', minDepth: 1, weight: 5 },
  club: { class: 'weapon', mass: 30, name: 'club', description: 'A length of heavy wood.', damage: [2, 7], skill: 'blunt', made: 'wood', minDepth: 1, weight: 5 },
  shortSword: { class: 'weapon', mass: 30, name: 'short sword', description: 'A plain, serviceable blade.', damage: [3, 7], skill: 'blades', made: 'iron', minDepth: 2, weight: 4 },
  mace: { class: 'weapon', mass: 30, name: 'mace', description: 'A flanged iron head on a stout haft.', damage: [3, 9], skill: 'blunt', made: 'iron', minDepth: 3, weight: 3 },
  greatsword: { class: 'weapon', mass: 150, name: 'greatsword', description: 'A blade as long as its bearer, made to end a fight in one stroke.', damage: [5, 11], skill: 'blades', made: 'iron', minDepth: 5, weight: 2 },

  paddedJacket: { class: 'armour', mass: 100, name: 'padded jacket', description: 'Quilted cloth. It keeps off the cold, and not much else.', evasion: 1, made: 'cloth', minDepth: 1, weight: 5 },
  leatherArmour: { class: 'armour', mass: 150, name: 'leather armour', description: 'Boiled leather, stiff and well worn.', evasion: 2, made: 'leather', minDepth: 1, weight: 4 },
  mailShirt: { class: 'armour', mass: 250, name: 'mail shirt', description: 'Riveted rings, heavy on the shoulders.', evasion: 3, made: 'iron', minDepth: 3, weight: 3 },
  platedCoat: { class: 'armour', mass: 450, name: 'plated coat', description: 'Steel plates over mail. It has outlasted several owners.', evasion: 4, made: 'iron', minDepth: 5, weight: 2 },

  inkOfMending: { class: 'ink', mass: 20, name: 'ink of mending', description: 'It closes wounds as it is drunk.', effect: 'mend', made: 'glass', minDepth: 1, weight: 8 },
  inkOfBlotting: { class: 'ink', mass: 20, name: 'ink of blotting', description: 'Sour, staining stuff. It hurts to drink, though it has never killed anyone.', effect: 'blot', made: 'glass', minDepth: 1, weight: 4 },
  inkOfQuickening: { class: 'ink', mass: 20, name: 'ink of quickening', description: 'It makes everything else seem to slow down for a while.', effect: 'quicken', made: 'glass', minDepth: 1, weight: 4 },
  inkOfVigour: { class: 'ink', mass: 20, name: 'ink of vigour', description: 'It leaves whoever drinks it a little more substantial than before.', effect: 'vigour', made: 'glass', minDepth: 2, weight: 2 },

  pageOfMapping: { class: 'page', mass: 5, name: 'page of mapping', description: 'It shows what lies around its reader.', effect: 'mapping', made: 'paper', minDepth: 1, weight: 5 },
  pageOfPassage: { class: 'page', mass: 5, name: 'page of passage', description: 'Whoever reads it is somewhere else on the level.', effect: 'passage', made: 'paper', minDepth: 1, weight: 4 },
  pageOfUnbinding: { class: 'page', mass: 5, name: 'page of unbinding', description: 'It lifts the curses from the things its reader is using.', effect: 'unbinding', made: 'paper', minDepth: 1, weight: 3 },
  blankPage: { class: 'page', mass: 5, name: 'blank page', description: 'There is nothing on it.', effect: 'blank', made: 'paper', minDepth: 1, weight: 2 },

  // Food carries NetHack's figures: a ration is its food ration, a hard biscuit its cram ration, an apple its apple.
  ration: { class: 'food', mass: 20, name: 'ration', description: 'Dried meat and hard bread in a twist of cloth. A day\'s eating.', nutrition: 800, turns: 5, made: 'food', minDepth: 1, weight: 6 },
  hardBiscuit: { class: 'food', mass: 15, name: 'hard biscuit', description: 'Baked to last, and it has. It fills whoever can get through it.', nutrition: 600, turns: 3, made: 'food', minDepth: 1, weight: 4 },
  apple: { class: 'food', mass: 2, name: 'apple', description: 'Small and a little soft. A mouthful.', nutrition: 50, turns: 1, made: 'food', minDepth: 1, weight: 4 },
  remains: { class: 'food', mass: 400, name: 'remains', description: 'What something left when it died. Fresh, they are food. They do not stay fresh.', nutrition: 0, turns: 1, made: 'flesh', minDepth: 99, weight: 0 },

  pickaxe: { class: 'tool', mass: 100, name: 'pickaxe', description: 'It breaks walls. Carry it, then hold Shift and a direction, or use it and choose one. Three turns a wall.', digs: true, made: 'wood', minDepth: 1, weight: 3 },
  blastingCharge: { class: 'charge', mass: 20, name: 'blasting charge', description: 'Throw it: it flies until something stops it and bursts there, breaking the walls around it and hurting whatever stands near, you included.', blast: [8, 14], made: 'powder', minDepth: 2, weight: 2 },

  glyph: { class: 'glyph', mass: 20, name: 'glyph', description: 'A small, bright mark, like a star with too many points. It is warm, and it is hard to look away from.', made: 'gold', minDepth: 99, weight: 0 },
} as const satisfies Record<string, ItemKind>;

export type ItemId = keyof typeof itemKinds;

/**
 * How many tiles a thing flies when thrown: half the thrower's strength,
 * less one for every 40 of its mass, and never less than one. This is
 * NetHack's sum.
 */
export const throwRange = (kind: ItemId, strength: number) =>
  Math.max(1, Math.floor(strength / 2) - Math.floor(itemKinds[kind].mass / 40));

export const itemIds = Object.keys(itemKinds) as ItemId[];

export const itemKind = (id: ItemId): ItemKind => itemKinds[id];

/** How an unknown ink looks: a colour, dealt to the inks afresh by each seed. */
export const inkColours = ['sepia', 'violet', 'crimson', 'verdigris', 'indigo', 'oak-gall', 'lampblack', 'vermilion'] as const;

export type InkColour = (typeof inkColours)[number];

/**
 * The colour a thing is drawn in, by name: an ink is the colour its vial is
 * described as, whether or not the player knows what it does, and anything
 * else is the colour of what it is made of. A view gives the name a shade.
 */
export const itemColour = (item: Pick<Item, 'kind'>, lore: Lore): InkColour | Material => {
  const kind: ItemKind = itemKinds[item.kind];
  const look = kind.class === 'ink' ? lore.looks[item.kind] : undefined;
  return inkColours.find((colour) => colour === look) ?? kind.made;
};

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
  /** The player has learned whether it is blessed or cursed, by laying it on an altar. */
  judged?: boolean;
  /** For remains: the kind of creature they are of. */
  of?: string;
  /** For remains: the game time the creature died at, which is how fresh they are. */
  died?: number;
  /** For remains: they are old enough that anyone can see they have gone bad. */
  faded?: boolean;
  /** For food that has been started on and left: how many turns' worth has been eaten. */
  eaten?: number;
};

/** An item the player carries, under the letter it was given when picked up. Things that stack share one. */
export type CarriedItem = Item & { letter: string };

/** The letters items are carried under, in the order they are given out. */
export const itemLetters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Whether two things go under one letter in the pack. Inks, pages, charges,
 * and food do when they are alike in every way, the gods' favour included:
 * two that look the same and won't stack differ in that. Equipment never does.
 */
type Stackable = Pick<Item, 'kind' | 'blessing' | 'eaten' | 'judged'>;

export const stacksWith = (a: Stackable, b: Stackable) => {
  const itemClass = itemKinds[a.kind].class;
  // Food stacks while it is whole. Remains never do: each is of its own creature, and as old as it is.
  const whole = itemClass === 'food' && a.kind !== 'remains' && a.eaten == null && b.eaten == null;
  // What is known of one is not known of the other, so they are told apart.
  return a.kind === b.kind && a.blessing === b.blessing && (a.judged === true) === (b.judged === true) &&
    (itemClass === 'ink' || itemClass === 'page' || itemClass === 'charge' || whole);
};

/**
 * What eating a thing to the end comes to: how much it feeds and how many
 * turns it takes. Remains take NetHack's time for a corpse, three turns and
 * one more for every 64 of their mass. Nothing, for what is not food.
 */
export const mealOf = (item: Pick<Item, 'kind' | 'of'>): { nutrition: number; turns: number } | undefined => {
  const kind: ItemKind = itemKinds[item.kind];
  if (kind.class !== 'food') return undefined;
  const remains = item.kind === 'remains' ? creatureKind(item.of ?? '')?.remains : undefined;
  if (remains == null) return { nutrition: kind.nutrition, turns: kind.turns };
  return { nutrition: remains.nutrition, turns: 3 + Math.floor(remains.mass / 64) };
};

/** The letter a thing would be carried under: that of its like, or the first free one. Nothing, if none is free. */
export const letterFor = (inventory: readonly CarriedItem[], item: Stackable) =>
  inventory.find((held) => stacksWith(held, item))?.letter ??
  [...itemLetters].find((free) => !inventory.some((held) => held.letter === free));

/** The character a view draws for an item lying on the floor, by its class. */
export const itemGlyphs: Record<ItemClass, string> = {
  weapon: ')', armour: '[', food: '%', ink: '!', page: '?', tool: '(', charge: '(', glyph: '*',
};

/** What the player knows of the inks and pages: which looks belong to which, and which they have learned. */
export type Lore = {
  /** How each kind of ink or page looks before it is known. */
  looks: Partial<Record<ItemId, string>>;
  /** The kinds the player has identified. */
  known: Partial<Record<ItemId, boolean>>;
};

/**
 * What the player would call an item: its true name if they know it, and how
 * it looks if they don't. Equipment is always known, tier and all, and so is
 * food: whose remains these are, whether they have plainly gone bad, and
 * whether a thing has been started on. A thing that has lain on an altar is
 * named with what that showed: blessed, uncursed, or cursed.
 */
export const describeItem = (item: Pick<Item, 'kind' | 'tier' | 'of' | 'eaten' | 'faded'> & Partial<Pick<Item, 'judged' | 'blessing'>>, lore: Lore): string => {
  const plain = nameOf(item, lore);
  return item.judged === true && item.blessing != null ? `${item.blessing} ${plain}` : plain;
};

const nameOf = (item: Pick<Item, 'kind' | 'tier' | 'of' | 'eaten' | 'faded'>, lore: Lore): string => {
  const kind: ItemKind = itemKinds[item.kind];
  if (kind.class === 'food') {
    const remains = `${item.faded === true ? 'faded ' : ''}${creatureKind(item.of ?? '')?.name ?? 'unknown'} remains`;
    const name = item.kind === 'remains' ? remains : kind.name;
    return item.eaten == null ? name : `partly eaten ${name}`;
  }
  if (kind.class === 'weapon' || kind.class === 'armour') {
    return item.tier === 0 ? kind.name : `${tierName(item.tier)} ${kind.name}`;
  }
  if ((kind.class !== 'ink' && kind.class !== 'page') || lore.known[item.kind] === true) return kind.name;
  const look = lore.looks[item.kind] ?? 'strange';
  return kind.class === 'ink' ? `vial of ${look} ink` : `page headed ${look}`;
};
