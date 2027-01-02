import type { CreatureId } from './creatures';

/**
 * What a god is. The gods are data, as creatures and things are. Each gives
 * its worshippers a gift and exacts a price, and both grow with the
 * worshipper's devotion (docs/PLAN.md, "The five authors").
 */
export type God = {
  /** The name its worshippers know it by. */
  name: string;
  /** The kind of story it tells. */
  genre: string;
  /** What it gives, as the player is told on being taken in. */
  gift: string;
  /** The creature it sends after one who takes the glyph and is not its own. */
  hunter: CreatureId;
  /** The creature it is when it comes in person. */
  self: CreatureId;
  /** What it takes, told the same way. Nothing, for a god whose price is in something the game does not have yet. */
  price?: string;
};

/**
 * The five. What each gives and takes today is a thin version of its entry
 * in the plan, kept to what the game already has.
 */
export const gods = {
  aelthara: {
    name: 'Aelthara',
    genre: 'fantasy',
    hunter: 'chosenOne',
    self: 'godAelthara',
    gift: 'More of what you find will be blessed, and less of it cursed.',
  },
  zenaris: {
    name: 'Zenaris',
    genre: 'science fiction',
    hunter: 'retrievalUnit',
    self: 'godZenaris',
    gift: 'What you throw flies further and strikes harder.',
    price: 'Your blows in hand are weaker.',
  },
  morrowgast: {
    name: 'Morrowgast',
    genre: 'horror',
    hunter: 'follower',
    self: 'godMorrowgast',
    gift: 'The dead leave more behind, and better.',
    price: 'Inks of mending do less for you.',
  },
  corvane: {
    name: 'Corvane',
    genre: 'noir',
    hunter: 'hiredGun',
    self: 'godCorvane',
    gift: 'You move more quietly, and find what is hidden more easily.',
  },
  harkwright: {
    name: 'Harkwright',
    genre: 'steampunk',
    hunter: 'clockworkBailiff',
    self: 'godHarkwright',
    gift: 'Your charges burst harder, and your armour turns more aside.',
    price: 'You are heard from further off.',
  },
} as const satisfies Record<string, God>;

export type GodId = keyof typeof gods;

export const godIds = Object.keys(gods) as GodId[];

/**
 * How far a worshipper's favour has carried them, from 1 to 3; nothing for
 * one out of favour. The gift and the price are both this many times over.
 */
export const devotionOf = (favour: number) => {
  if (favour < 0) return 0;
  if (favour < 20) return 1;
  return favour < 60 ? 2 : 3;
};

/** An altar: a place on a level that belongs to one god. */
export type Altar = { x: number; y: number; god: GodId };
