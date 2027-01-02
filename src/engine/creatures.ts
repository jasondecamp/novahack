import type { ItemClass, ItemId } from './items';

/**
 * What a kind of creature is. Creatures are data: the engine has no code for
 * any one of them, so the bestiary grows by adding rows.
 */
export type CreatureKind = {
  name: string;
  /** The letter it is drawn as. Capitals are kept for the larger and the playable. */
  glyph: string;
  /** What the player reads on inspecting one. */
  description: string;
  hp: number;
  /** 100 is the player's speed. */
  speed: number;
  /** The least and most damage of a hit. */
  damage: readonly [number, number];
  /** Each point of accuracy over the target's evasion adds a twentieth to the chance of a hit. */
  accuracy: number;
  evasion: number;
  /**
   * How it acts. `hunt` comes for the player once it has noticed them and
   * wanders otherwise; `erratic` does the same but moves at random half the
   * time; `still` does nothing until it is hurt, and hunts from then on.
   */
  behaviour: 'hunt' | 'erratic' | 'still';
  /**
   * How hard it is. What turns up depends on how deep the level is and how
   * far the player has come (`toughnessRange`).
   */
  toughness: number;
  /** How common it is among the kinds that can turn up. None, for one that is placed by hand. */
  weight: number;
  /** How many turn up together, least and most, for a kind that keeps company. */
  pack?: readonly [number, number];
  /** The experience killing one is worth. */
  experience: number;
  /** Too small to have been carrying anything heavy: what it leaves on dying is only ever an ink or a page. */
  small?: boolean;
  /**
   * The classes of thing it picks up when it comes across them. It fights
   * with the best weapon and armour it has taken, and leaves it all on dying.
   */
  takes?: readonly ItemClass[];
  /** It has the hands, or the wits, to open a door that is shut. The rest are stopped by one. */
  opens?: boolean;
  /** It breaks down a door that is locked. */
  breaks?: boolean;
  /**
   * What one of its kind may start out carrying: one time in `odds`, one of
   * these weapons, and half as often one of these pieces of armour. Only
   * what suits the creature is listed.
   */
  gear?: { odds: number; weapons: readonly ItemId[]; armour?: readonly ItemId[] };
  /**
   * The shapes it takes as it is hurt: at each third of its health lost it
   * becomes the next of these, fighting with that creature's numbers.
   */
  shifts?: readonly string[];
  /** One of the great ones of the dungeon. A view shows its name and its health for as long as the fight lasts. */
  boss?: boolean;
  /**
   * What it leaves to be eaten, if it leaves anything: how heavy the remains
   * are, which is how long they take to eat, and how much they feed. The
   * figures are NetHack's for the nearest creature it has. `effect` is what
   * eating them all does.
   */
  remains?: { mass: number; nutrition: number; effect?: RemainsEffect };
  /**
   * How its letter is drawn, beyond what its state does to it: `hollow` is
   * an outline with nothing inside, `spectral` comes and goes, and `ink` is
   * as heavy as type gets.
   */
  look?: 'hollow' | 'spectral' | 'ink';
};

/** What eating a creature's remains to the end can do: quicken the eater for a while, or make them stronger. */
export type RemainsEffect = 'quicken' | 'strength';

/**
 * The creatures of the void: the dead and the emptied (docs/PLAN.md, "The
 * void"). A hollow thing is another creature the void has left soulless.
 */
export const creatureKinds = {
  voidbug: {
    name: 'voidbug',
    glyph: 'x',
    description: 'A skittering scrap of nothing, never quite where it was. There is never only one.',
    hp: 3,
    speed: 130,
    damage: [1, 2],
    accuracy: 0,
    evasion: 4,
    behaviour: 'erratic',
    toughness: 0,
    weight: 3,
    pack: [3, 5],
    experience: 3,
    small: true,
  },
  hollowRat: {
    name: 'hollow rat',
    glyph: 'r',
    description: 'What is left of a rat when everything inside it has gone. It still bites.',
    hp: 5,
    speed: 90,
    damage: [1, 3],
    accuracy: 1,
    evasion: 0,
    behaviour: 'hunt',
    toughness: 0,
    weight: 5,
    experience: 4,
    small: true,
    remains: { mass: 20, nutrition: 250 },
    look: 'hollow',
  },
  husk: {
    name: 'husk',
    glyph: 'h',
    description: 'The emptied shell of something, sitting where it stopped. It will go on sitting unless disturbed.',
    hp: 10,
    speed: 100,
    damage: [2, 4],
    accuracy: 1,
    evasion: 0,
    behaviour: 'still',
    toughness: 1,
    weight: 2,
    experience: 8,
    opens: true,
    gear: { odds: 4, weapons: ['dagger', 'club'], armour: ['paddedJacket'] },
    remains: { mass: 1450, nutrition: 400 },
    look: 'hollow',
  },
  hollowWolf: {
    name: 'hollow wolf',
    glyph: 'd',
    description: 'A wolf with nothing behind its eyes. It hunts because hunting is all that is left of it.',
    hp: 8,
    speed: 130,
    damage: [2, 5],
    accuracy: 2,
    evasion: 1,
    behaviour: 'hunt',
    toughness: 2,
    weight: 4,
    experience: 10,
    remains: { mass: 500, nutrition: 250, effect: 'quicken' },
    look: 'hollow',
  },
  spectre: {
    name: 'spectre',
    glyph: 's',
    description: 'A shape the colour of the walls, where somebody used to be.',
    hp: 12,
    speed: 110,
    damage: [3, 7],
    accuracy: 3,
    evasion: 3,
    behaviour: 'hunt',
    toughness: 4,
    weight: 3,
    experience: 20,
    opens: true,
    takes: ['ink', 'page'],
    look: 'spectral',
  },
  hollowGiant: {
    name: 'hollow giant',
    glyph: 'H',
    description: 'A giant worn through like an old coat. It is slow, and it does not need to be fast.',
    hp: 28,
    speed: 70,
    damage: [4, 9],
    accuracy: 2,
    evasion: 0,
    behaviour: 'hunt',
    toughness: 5,
    weight: 2,
    experience: 40,
    opens: true,
    breaks: true,
    takes: ['weapon', 'armour'],
    gear: { odds: 3, weapons: ['club', 'mace'] },
    remains: { mass: 2250, nutrition: 750, effect: 'strength' },
    look: 'hollow',
  },
  hollowKnight: {
    name: 'hollow knight',
    glyph: 'K',
    description: 'A suit of armour still standing its watch, with no one in it. It has had a very long time to practise.',
    hp: 30,
    speed: 100,
    damage: [5, 10],
    accuracy: 4,
    evasion: 3,
    behaviour: 'hunt',
    toughness: 7,
    weight: 2,
    experience: 60,
    opens: true,
    takes: ['weapon', 'armour'],
    gear: { odds: 2, weapons: ['shortSword', 'mace', 'greatsword'], armour: ['mailShirt', 'platedCoat'] },
    look: 'hollow',
  },
  atrament: {
    name: 'Atrament',
    glyph: '&',
    description: 'A vast, slow tide of ink that came for what lies here and has not left. It is whatever shape it needs to be.',
    hp: 70,
    speed: 100,
    damage: [4, 9],
    accuracy: 3,
    evasion: 1,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 300,
    opens: true,
    breaks: true,
    look: 'ink',
    boss: true,
    shifts: ['hollowWolf', 'hollowGiant'],
  },
  // The hunters: one to a god, each a cliché of its genre, sent after
  // whoever takes the glyph. They are placed by hand, never met by chance.
  // The gods themselves follow: each is its hunter three times over and
  // better at everything, a first sketch until what each can do is designed.
  // Each is drawn as a printer's mark, which no mere creature is.
  chosenOne: {
    name: 'Chosen One',
    glyph: 'C',
    description: 'A farm boy with a birthmark and a sword that was waiting for him. Everything has always gone his way.',
    hp: 55,
    speed: 100,
    damage: [5, 10],
    accuracy: 4,
    evasion: 3,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 165,
    opens: true,
    boss: true,
  },
  retrievalUnit: {
    name: 'Retrieval Unit',
    glyph: 'U',
    description: 'It has been told what to bring back, and was not told to be careful about it.',
    hp: 50,
    speed: 110,
    damage: [4, 9],
    accuracy: 5,
    evasion: 2,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 150,
    opens: true,
    boss: true,
    breaks: true,
  },
  follower: {
    name: 'Follower',
    glyph: 'F',
    description: 'It is always a little way behind you. It was there before you looked, too.',
    hp: 45,
    speed: 80,
    damage: [6, 11],
    accuracy: 3,
    evasion: 4,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 135,
    opens: true,
    boss: true,
    look: 'spectral',
  },
  hiredGun: {
    name: 'Hired Gun',
    glyph: 'G',
    description: 'Nothing personal. Somebody paid, and he has never yet given the money back.',
    hp: 40,
    speed: 130,
    damage: [4, 8],
    accuracy: 5,
    evasion: 3,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 120,
    opens: true,
    boss: true,
  },
  clockworkBailiff: {
    name: 'Clockwork Bailiff',
    glyph: 'B',
    description: 'Brass, steam, and a writ. It has come to collect, and it does not tire.',
    hp: 65,
    speed: 80,
    damage: [5, 11],
    accuracy: 3,
    evasion: 4,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 195,
    opens: true,
    boss: true,
    breaks: true,
  },
  godAelthara: {
    name: 'Aelthara',
    glyph: '§',
    description: 'The god of fantasy, in person, and in a great many adjectives.',
    hp: 165,
    speed: 100,
    damage: [9, 14],
    accuracy: 7,
    evasion: 5,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 495,
    opens: true,
    boss: true,
  },
  godZenaris: {
    name: 'Zenaris',
    glyph: '¤',
    description: 'The god of science fiction, in person: cold, exact, and very sure of the future.',
    hp: 150,
    speed: 110,
    damage: [8, 13],
    accuracy: 8,
    evasion: 4,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 450,
    opens: true,
    boss: true,
    breaks: true,
  },
  godMorrowgast: {
    name: 'Morrowgast',
    glyph: '¶',
    description: 'The god of horror, in person. You knew it would be here at the end.',
    hp: 135,
    speed: 100,
    damage: [10, 15],
    accuracy: 6,
    evasion: 6,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 405,
    opens: true,
    boss: true,
    look: 'spectral',
  },
  godCorvane: {
    name: 'Corvane',
    glyph: '‡',
    description: 'The god of noir, in person, with the rain coming in behind.',
    hp: 120,
    speed: 130,
    damage: [8, 12],
    accuracy: 8,
    evasion: 5,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 360,
    opens: true,
    boss: true,
  },
  godHarkwright: {
    name: 'Harkwright',
    glyph: '®',
    description: 'The god of steampunk, in person, and in a great deal of brass.',
    hp: 195,
    speed: 100,
    damage: [9, 15],
    accuracy: 6,
    evasion: 6,
    behaviour: 'hunt',
    toughness: 99,
    weight: 0,
    experience: 585,
    opens: true,
    boss: true,
    breaks: true,
  },
} as const satisfies Record<string, CreatureKind>;

export type CreatureId = keyof typeof creatureKinds;

/**
 * How tough the creatures that turn up are, at the least and the most: the
 * most is halfway between the level's depth and the player's level, and the
 * least is a sixth of the depth. So a strong player meets harder things on
 * an easy level, and the weakest things stop turning up far down.
 */
export const toughnessRange = (depth: number, playerLevel: number) => ({
  least: Math.floor(depth / 6),
  most: Math.floor((depth + playerLevel) / 2),
});

export const creatureIds = Object.keys(creatureKinds) as CreatureId[];

const isCreatureId = (kind: string): kind is CreatureId => kind in creatureKinds;

/** The row for a kind of creature, or nothing if the name is not one (the player's is not). */
export const creatureKind = (kind: string): CreatureKind | undefined =>
  (isCreatureId(kind) ? creatureKinds[kind] : undefined);
