/**
 * Who the player is: the data for races, roles, attributes, traits, and
 * skills, and the sums that turn them into the numbers the game plays with.
 * All of it is tables; nothing here knows about any one race or role.
 */
import type { GodId } from './gods';

export const attributeNames = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'] as const;
export type AttributeName = (typeof attributeNames)[number];
export type Attributes = Record<AttributeName, number>;

/** An attribute is never below or above these. */
export const attributeRange = { least: 3, most: 18 } as const;
/** The points a player places on top of what race and role give. */
export const pointsToPlace = 6;

/**
 * The standing effects there are. Anything can confer one: a race does
 * to begin with, and an ink, a piece of equipment, or a god may later.
 */
export const traits = {
  quickMending: { name: 'Quick mending', note: 'Mends twice as fast.' },
  slowMending: { name: 'Slow mending', note: 'Mends half as fast.' },
  noMending: { name: 'No mending', note: 'Does not mend with time.' },
  feeding: { name: 'Feeding', note: 'Takes a little health from each kill.' },
  thickHide: { name: 'Thick hide', note: 'A little harder to hit.' },
  thinSkin: { name: 'Thin skin', note: 'A little easier to hit.' },
  farSight: { name: 'Far sight', note: 'Sees further.' },
  sturdy: { name: 'Sturdy', note: 'Has more health.' },
  slow: { name: 'Slow', note: 'Acts a little less often.' },
} as const;

export type TraitId = keyof typeof traits;

type Leanings = Partial<Attributes>;

/**
 * The races. Each has the letter its player wears, how it leans, and the
 * traits it starts with: a mild benefit and a mild drawback. Which race has
 * which is provisional (docs/PLAN.md, "Traits").
 */
export const races = {
  human: {
    name: 'Human',
    glyph: '@',
    description: 'Unremarkable, adaptable, and hard to kill, getting by on nerve and luck.',
    leanings: {},
    traits: ['quickMending'],
  },
  draconian: {
    name: 'Draconian',
    glyph: 'D',
    description: 'Dragon-blooded and scaled, proud and hot-tempered, with no talent for subtlety.',
    leanings: { strength: 1, constitution: 1, dexterity: -1, charisma: -1 },
    traits: ['thickHide', 'slowMending'],
  },
  xeno: {
    name: 'Xeno',
    glyph: 'X',
    description: 'A stranger and a guest, from somewhere nobody here has a word for.',
    leanings: { dexterity: 1, intelligence: 1, strength: -1, constitution: -1 },
    traits: ['farSight', 'thinSkin'],
  },
  revenant: {
    name: 'Revenant',
    glyph: 'R',
    description: 'Someone who died and came back, and does not live as the living do.',
    leanings: { wisdom: 1, constitution: 1, charisma: -2 },
    traits: ['feeding', 'noMending'],
  },
  automaton: {
    name: 'Automaton',
    glyph: 'A',
    description: 'A clockwork person, sturdy and slow to mend.',
    leanings: { constitution: 2, strength: 1, dexterity: -2, charisma: -1 },
    traits: ['sturdy', 'noMending', 'slow'],
  },
} as const satisfies Record<string, {
  name: string;
  glyph: string;
  description: string;
  leanings: Leanings;
  traits: readonly TraitId[];
}>;

export type RaceId = keyof typeof races;
export const raceIds = Object.keys(races) as RaceId[];

/** What can be trained. Using a skill trains it; advancing it is the player's choice. */
export const skills = {
  bareHands: 'Bare hands',
  blades: 'Blades',
  blunt: 'Blunt weapons',
  armour: 'Armour',
  stealth: 'Stealth',
} as const;

export type SkillId = keyof typeof skills;
export const skillIds = Object.keys(skills) as SkillId[];

/** How good someone is at a skill, from 0. A role caps each skill at one of these. */
export const rankNames = ['unskilled', 'basic', 'skilled', 'expert', 'master'] as const;

/** How much use it takes to be ready to advance to a rank. */
export const trainingFor = (rank: number) => 25 * rank * rank;

type Kit = { kind: string; equip?: boolean; tier?: number }[];

/**
 * The roles built so far: three of the seven. A role leans the attributes,
 * sets where each skill starts and how far it can go, gives a starting kit,
 * and tilts what a level holds toward its own kind of thing.
 */
export const roles = {
  vanguard: {
    name: 'Vanguard',
    description: 'A front-line fighter, good with weapons and armour.',
    leanings: { strength: 2, constitution: 1 },
    start: { blades: 1, armour: 1 },
    caps: { bareHands: 1, blades: 3, blunt: 3, armour: 3, stealth: 1 },
    kit: [{ kind: 'shortSword', equip: true }, { kind: 'leatherArmour', equip: true }, { kind: 'inkOfMending' }, { kind: 'ration' }],
    favours: { weapon: 1.6, armour: 1.6 },
    martial: false,
    god: 'aelthara',
  },
  breacher: {
    name: 'Breacher',
    description: 'Gets through whatever is in the way, by hand or by blast.',
    leanings: { strength: 1, constitution: 2 },
    start: { bareHands: 1 },
    caps: { bareHands: 4, blades: 1, blunt: 2, armour: 1, stealth: 1 },
    kit: [{ kind: 'pickaxe' }, { kind: 'blastingCharge' }, { kind: 'blastingCharge' }, { kind: 'inkOfMending' }, { kind: 'ration' }],
    favours: { charge: 3, tool: 1.5 },
    martial: true,
    god: 'harkwright',
  },
  sneak: {
    name: 'Sneak',
    description: 'Steals, goes unseen, and strikes before anything knows they are there.',
    leanings: { dexterity: 2, charisma: 1 },
    start: { stealth: 1, blades: 1 },
    caps: { bareHands: 2, blades: 3, blunt: 1, armour: 1, stealth: 3 },
    kit: [{ kind: 'dagger', equip: true }, { kind: 'paddedJacket', equip: true }, { kind: 'pageOfPassage' }, { kind: 'ration' }],
    favours: { ink: 1.5, page: 1.5 },
    martial: false,
    god: 'corvane',
  },
} as const satisfies Record<string, {
  name: string;
  description: string;
  leanings: Leanings;
  start: Partial<Record<SkillId, number>>;
  caps: Record<SkillId, number>;
  kit: Kit;
  /** How much likelier each class of thing is to turn up for this role. */
  favours: Record<string, number>;
  /** Fights better barehanded with every few levels of experience. */
  martial: boolean;
  /** The god likeliest to answer one of this role who prays without having one. */
  god: GodId;
}>;

export type RoleId = keyof typeof roles;
export const roleIds = Object.keys(roles) as RoleId[];

/** A character, as chosen before a run. */
export type Character = {
  name: string;
  race: RaceId;
  role: RoleId;
  /** Where the points to place went. */
  placed: Leanings;
  /** Which of the prepared portraits the player chose. */
  portrait: number;
};

export const defaultCharacter: Character = { name: 'Nobody', race: 'human', role: 'vanguard', placed: {}, portrait: 0 };

const clampAttribute = (value: number) => Math.min(attributeRange.most, Math.max(attributeRange.least, Math.round(value)));

/** How many of the points to place a character has used. Placed points are never negative. */
export const pointsPlaced = (placed: Leanings) =>
  attributeNames.reduce((sum, name) => sum + Math.max(0, Math.floor(placed[name] ?? 0)), 0);

/**
 * A character's starting attributes: ten each, leaned by race and role, plus
 * the points the player placed. Points beyond the allowance are ignored, in
 * the order of `attributeNames`.
 */
export const startingAttributes = ({ race, role, placed }: Character): Attributes => {
  let left = pointsToPlace;
  const attributes = {} as Attributes;
  attributeNames.forEach((name) => {
    const raceLeaning: Leanings = races[race].leanings;
    const roleLeaning: Leanings = roles[role].leanings;
    const base = clampAttribute(10 + (raceLeaning[name] ?? 0) + (roleLeaning[name] ?? 0));
    const wanted = Math.max(0, Math.floor(placed[name] ?? 0));
    const given = Math.min(wanted, left, attributeRange.most - base);
    left -= given;
    attributes[name] = base + given;
  });
  return attributes;
};

/** The skill ranks a role starts with. */
export const startingSkills = (role: RoleId): Record<SkillId, number> => {
  const start: Partial<Record<SkillId, number>> = roles[role].start;
  return Object.fromEntries(skillIds.map((id) => [id, start[id] ?? 0])) as Record<SkillId, number>;
};

const half = (value: number) => Math.floor((value - 10) / 2);

/** What strength adds to the damage of a blow. */
export const damageBonus = (attributes: Attributes) => half(attributes.strength);
/** What dexterity adds to the chance of landing one. */
export const hitBonus = (attributes: Attributes) => half(attributes.dexterity);
/** What dexterity adds to the chance of avoiding one. */
export const dodgeBonus = (attributes: Attributes) => Math.floor((attributes.dexterity - 10) / 3);

/** The most health a character has at a level of experience. */
export const healthAt = (attributes: Attributes, level: number, traitIds: readonly TraitId[]) => {
  const perLevel = 3 + Math.max(0, half(attributes.constitution));
  const sturdy = traitIds.includes('sturdy') ? 6 : 0;
  return Math.max(1, 20 + (attributes.constitution - 10) * 2 + sturdy + perLevel * (level - 1));
};

/** The highest level of experience. */
export const topLevel = 30;
/** The experience it takes to reach a level. */
export const experienceFor = (level: number) => 20 * (level - 1) * (level - 1);
/** The level a sum of experience amounts to. */
export const levelFor = (experience: number) => {
  let level = 1;
  while (level < topLevel && experience >= experienceFor(level + 1)) level += 1;
  return level;
};

/** An attribute point is the player's to place at every level that divides by this. */
export const attributePointEvery = 5;
/** How much use it takes for an attribute to grow by itself, the first time; more each time after. */
export const exerciseToGrow = 60;
