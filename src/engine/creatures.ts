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
   * How it acts. `hunt` comes for the player on sight and wanders otherwise;
   * `erratic` does the same but moves at random half the time; `still` does
   * nothing until it is hurt, and hunts from then on.
   */
  behaviour: 'hunt' | 'erratic' | 'still';
  /** The first level it turns up on. */
  minDepth: number;
  /** How common it is among the kinds that can turn up. */
  weight: number;
};

/** The player's own numbers, until races and roles give each character theirs. */
export const playerKind = {
  hp: 24,
  speed: 100,
  damage: [2, 6],
  accuracy: 2,
  evasion: 2,
} as const;

/**
 * The creatures of the void: things of the page itself, belonging to none of
 * the five authors (docs/PLAN.md, "The void").
 */
export const creatureKinds = {
  typo: {
    name: 'typo',
    glyph: 't',
    description: 'A slip of the pen that got loose. It is never quite where it should be.',
    hp: 3,
    speed: 130,
    damage: [1, 2],
    accuracy: 0,
    evasion: 4,
    behaviour: 'erratic',
    minDepth: 1,
    weight: 5,
  },
  orphan: {
    name: 'orphan',
    glyph: 'o',
    description: 'A line stranded at the foot of a page, slow and hungry for company.',
    hp: 5,
    speed: 80,
    damage: [1, 3],
    accuracy: 1,
    evasion: 0,
    behaviour: 'hunt',
    minDepth: 1,
    weight: 5,
  },
  placeholder: {
    name: 'placeholder',
    glyph: 'p',
    description: 'Text that was only ever meant to hold a space. It will go on holding it unless disturbed.',
    hp: 10,
    speed: 100,
    damage: [2, 4],
    accuracy: 1,
    evasion: 0,
    behaviour: 'still',
    minDepth: 1,
    weight: 2,
  },
  widow: {
    name: 'widow',
    glyph: 'w',
    description: 'A last line carried over alone to the top of the next page. It has not forgiven it.',
    hp: 7,
    speed: 100,
    damage: [1, 4],
    accuracy: 2,
    evasion: 1,
    behaviour: 'hunt',
    minDepth: 2,
    weight: 4,
  },
  blot: {
    name: 'blot',
    glyph: 'b',
    description: 'A spill of ink that never dried. It spreads slowly and is hard to shift.',
    hp: 16,
    speed: 60,
    damage: [2, 6],
    accuracy: 2,
    evasion: 0,
    behaviour: 'hunt',
    minDepth: 3,
    weight: 3,
  },
  erasure: {
    name: 'erasure',
    glyph: 'e',
    description: 'The place where something was rubbed out, still rubbing.',
    hp: 12,
    speed: 110,
    damage: [3, 7],
    accuracy: 3,
    evasion: 2,
    behaviour: 'hunt',
    minDepth: 5,
    weight: 2,
  },
} as const satisfies Record<string, CreatureKind>;

export type CreatureId = keyof typeof creatureKinds;

export const creatureIds = Object.keys(creatureKinds) as CreatureId[];

const isCreatureId = (kind: string): kind is CreatureId => kind in creatureKinds;

/** The row for a kind of creature, or nothing if the name is not one (the player's is not). */
export const creatureKind = (kind: string): CreatureKind | undefined =>
  (isCreatureId(kind) ? creatureKinds[kind] : undefined);

/** The numbers an actor fights with, whoever it is. */
export const combatKind = (kind: string) => creatureKind(kind) ?? playerKind;
