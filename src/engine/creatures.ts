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
  /** The first level it turns up on. */
  minDepth: number;
  /** How common it is among the kinds that can turn up. None, for one that is placed by hand. */
  weight: number;
  /** The experience killing one is worth. */
  experience: number;
  /**
   * The shapes it takes as it is hurt: at each third of its health lost it
   * becomes the next of these, fighting with that creature's numbers.
   */
  shifts?: readonly string[];
};

/**
 * The creatures of the void: the dead and the emptied (docs/PLAN.md, "The
 * void"). A hollow thing is another creature the void has left soulless.
 */
export const creatureKinds = {
  voidbug: {
    name: 'voidbug',
    glyph: 'x',
    description: 'A skittering scrap of nothing. It is never quite where it was.',
    hp: 3,
    speed: 130,
    damage: [1, 2],
    accuracy: 0,
    evasion: 4,
    behaviour: 'erratic',
    minDepth: 1,
    weight: 5,
    experience: 3,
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
    minDepth: 1,
    weight: 5,
    experience: 4,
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
    minDepth: 1,
    weight: 2,
    experience: 8,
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
    minDepth: 2,
    weight: 4,
    experience: 10,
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
    minDepth: 4,
    weight: 3,
    experience: 20,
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
    minDepth: 5,
    weight: 2,
    experience: 40,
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
    minDepth: 6,
    weight: 2,
    experience: 60,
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
    minDepth: 99,
    weight: 0,
    experience: 300,
    shifts: ['hollowWolf', 'hollowGiant'],
  },
} as const satisfies Record<string, CreatureKind>;

export type CreatureId = keyof typeof creatureKinds;

export const creatureIds = Object.keys(creatureKinds) as CreatureId[];

const isCreatureId = (kind: string): kind is CreatureId => kind in creatureKinds;

/** The row for a kind of creature, or nothing if the name is not one (the player's is not). */
export const creatureKind = (kind: string): CreatureKind | undefined =>
  (isCreatureId(kind) ? creatureKinds[kind] : undefined);
