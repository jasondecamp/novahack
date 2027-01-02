import type { AttributeName, Attributes, Character, SkillId, TraitId } from './character';
import type { RemainsEffect } from './creatures';
import type { Altar, GodId } from './gods';
import type { CarriedItem, InkEffect, Item, ItemId, Lore, PageEffect } from './items';
import type { RngState } from './rng';
import type { Trap, TrapId } from './traps';

/**
 * What a tile is. A `doorway` has no door in it, or a broken one. A hidden
 * door or passage is wall to everything, sight and sound included, until a
 * search finds it.
 */
export type Terrain =
  | 'floor' | 'wall' | 'stairsDown' | 'stairsUp'
  | 'doorway' | 'doorOpen' | 'doorClosed' | 'doorLocked'
  | 'hiddenDoor' | 'hiddenPassage';

/**
 * One level of the dungeon. Each array is row by row, `width` tiles to a row.
 * Terrain can change during play; a `fixed` tile is one a rule has designated
 * indestructible.
 */
export type Level = {
  width: number;
  height: number;
  terrain: Terrain[];
  fixed: boolean[];
  /** The tiles the player can see right now. */
  visible: boolean[];
  /** The tiles the player has ever seen, which they remember. */
  seen: boolean[];
  /** The traps on it, found and not. */
  traps: Trap[];
  /** The altars on it. An altar stands on open floor, and things can lie on it. */
  altars: Altar[];
  /** Nothing new comes to this level while the player is on it. A level drawn by hand is like this. */
  closed?: boolean;
};

export type Actor = {
  id: number;
  /** `player`, or the name of a row in the creature table. */
  kind: string;
  /** The character a view draws for this actor. */
  glyph: string;
  x: number;
  y: number;
  /** 100 is normal. An action takes less time the faster its actor is. */
  speed: number;
  /** The game time at which this actor may next act. */
  readyAt: number;
  hp: number;
  maxHp: number;
  /** It has been hurt, which rouses a creature that was keeping still. */
  provoked: boolean;
  /** It has noticed the player. A blow against one that hasn't is a blow unseen. */
  aware: boolean;
  /** It sleeps, and neither sees nor hears. Only a blast or a blow wakes it. */
  asleep: boolean;
  /** Where the last sound it heard came from, or where it last saw the player: the place it is going to look. */
  heard?: { x: number; y: number };
  /** The kind of creature a shapeshifter is fighting as, when it has taken another's shape. Its glyph is that kind's. */
  form?: string;
  /** How many more turns a trap has hold of it: it can fight, but not move from where it is. */
  held?: number;
  /** It was sent to bar the way out, and the way stays barred while it lives. */
  guard?: boolean;
  /** What a creature has picked up. It fights with the best of it, and leaves it all where it dies. */
  carrying?: Item[];
};

/** A level the player has left, kept as it was, with the creatures and things still on it. */
export type Floor = {
  level: Level;
  actors: Actor[];
  items: Item[];
  /** The game time at which the player left it. */
  leftAt: number;
  /** More creatures have come to it since the player took the glyph. */
  refilled: boolean;
};

/** What the player has become over the run: everything about them that grows. */
export type Growth = {
  /** The sum of experience gained. The level of experience follows from it. */
  experience: number;
  level: number;
  attributes: Attributes;
  traits: TraitId[];
  /** The rank reached in each skill. */
  skills: Record<SkillId, number>;
  /** How much each skill has been used since the game began. */
  training: Record<SkillId, number>;
  /** Points to spend on advancing skills, one earned at each level. */
  skillPoints: number;
  /** Points to spend on attributes, one earned every few levels. */
  attributePoints: number;
  /** How much each attribute has been exercised toward growing by itself. */
  exercise: Attributes;
};

/**
 * The whole game, as plain data: it survives `JSON.stringify` and carries its
 * random stream with it, so saving, replaying, and syncing are one mechanism.
 */
export type GameState = {
  seed: number;
  /** The stream play draws from. A level's layout and contents each have one of their own, made when the level is. */
  streams: { play: RngState };
  /** Game time elapsed. A normal action by a normal actor takes 100. */
  time: number;
  /** How far in the player is; the first level is 1. */
  depth: number;
  /** The level the player is on. */
  level: Level;
  /** Everyone on that level, the player included. */
  actors: Actor[];
  /** The things lying on that level. */
  items: Item[];
  /** What the player carries. */
  inventory: CarriedItem[];
  /** The ids of the items the player has in hand and on. */
  equipped: { weapon?: number; armour?: number };
  /** Who the player chose to be. */
  character: Character;
  /** What they have become. */
  growth: Growth;
  /** What the player knows of inks and pages. */
  lore: Lore;
  /** Passing states of the player, each by the game time at which it ends. */
  effects: { quickUntil: number; slowUntil: number };
  /**
   * The player's luck, from -10 to 10, which they are never told. It tilts
   * searching, taking traps apart, kicking doors in, and prayer, and drifts
   * back toward nothing with time.
   */
  luck: number;
  /** The player's standing with the gods. */
  faith: {
    /** The god they worship, if they have one. */
    god?: GodId;
    /** Their favour with that god. Below nothing they are out of favour, and prayer is not safe. */
    favour: number;
    /** How many turns must pass before a prayer can be answered again. */
    wait: number;
    /**
     * Where the player stands with their god over the glyph, once they hold
     * it. The god `offered` a gift for its return and waits to be answered;
     * the gift was `taken`, and the glyph promised; it was `refused`; or the
     * god, out of patience with them, `demanded` the glyph and offered nothing.
     */
    bargain?: 'offered' | 'taken' | 'refused' | 'demanded';
    /** They took the glyph with no god, and every god is against them: no prayer is safe again. */
    forsaken?: boolean;
    /**
     * At the way out, with the glyph: their god has `asked` for it and waits
     * to be answered, or they have `defied` their god and must fight their way past what it sent.
     */
    standoff?: 'asked' | 'defied';
  };
  /**
   * How fed the player is, in NetHack's units: it falls by one a turn, and a
   * ration is worth 800. `hungerStage` says what a figure means.
   */
  nutrition: number;
  /** A wall the player began to break and was stopped at: where, and how many turns' work is done. Going back to it takes up from there. */
  digging?: { x: number; y: number; done: number };
  /** The levels the player has left, by depth. Nothing on them moves until the player returns. */
  floors: Record<number, Floor>;
  /** The creatures that have fallen to a level while the player was not on it, by depth. They are there when the player next is. */
  fallen: Record<number, Actor[]>;
  playerId: number;
  nextActorId: number;
  nextItemId: number;
  /** How many creatures the player has killed. */
  kills: number;
  /** The level the current one was refilled on, if the player holds the glyph. */
  refilledHere: boolean;
  /** The deepest level the player has reached. */
  deepest: number;
  /** The run used cheat mode. This is never unset. */
  cheated: boolean;
  /**
   * Set when the run has ended: in death, with the kind of creature that did
   * it, or of trap, or of thing that burst, or `starvation`, `choking`, or `taintedRemains`; in getting out
   * with the glyph, or in handing it to their god; or in the player giving the run up.
   */
  over?:
    | { outcome: 'died'; killedBy: string }
    /** They `ascended`, keeping the glyph, or `returned` it to their god. */
    | { outcome: 'won'; ending: 'ascended' | 'returned'; god?: GodId }
    | { outcome: 'abandoned' };
};

/**
 * How fed the player is. `hungry` is only a warning; the `weak` are less
 * strong; the `fainting` pass out now and then, and starve if it goes on.
 * The `satiated` have eaten more than they needed.
 */
export type HungerStage = 'satiated' | 'fed' | 'hungry' | 'weak' | 'fainting';

/** One step on the grid; -1, 0, or 1 on each axis. */
export type Step = -1 | 0 | 1;

export type Command =
  /** Walk a step, or attack whoever stands there. */
  | { type: 'move'; dx: Step; dy: Step }
  | { type: 'dig'; dx: Step; dy: Step }
  /** Pick up what lies here: the things named by id, or the topmost if none are. */
  | { type: 'pickUp'; items?: readonly number[] }
  /** Look over the eight tiles around for what is hidden. */
  | { type: 'search' }
  /** Kick a door in. */
  | { type: 'kick'; dx: Step; dy: Step }
  /** Shut an open door. */
  | { type: 'close'; dx: Step; dy: Step }
  /** Take apart a trap that has been found. */
  | { type: 'untrap'; dx: Step; dy: Step }
  /**
   * The item commands name what they act on by its id. Drinking, reading, wielding, and wearing
   * also take a thing lying where the player stands, which is picked up first.
   */
  /** `more` names further things to put down in the same action. */
  | { type: 'drop'; item: number; more?: readonly number[] }
  | { type: 'drink'; item: number }
  | { type: 'read'; item: number }
  | { type: 'wield'; item: number }
  | { type: 'wear'; item: number }
  | { type: 'takeOff'; item: number }
  /** Eat a thing carried, or one lying where the player stands. It takes as many turns as the meal does, unless something breaks in. */
  | { type: 'eat'; item: number }
  /** Offer a thing on the altar underfoot: remains, to the player's god. */
  | { type: 'offer'; item: number }
  /** Pray: to the player's god, to the god of the altar underfoot, or to whoever will listen. */
  | { type: 'pray' }
  /** Answer what a god has asked: whether to take its gift for the glyph's return, or, at the way out, whether to hand the glyph over. */
  | { type: 'answer'; yes: boolean }
  /** Throw a thing that way. */
  | { type: 'throw'; item: number; dx: Step; dy: Step }
  /** Spend a skill point on a skill that has been used enough. */
  | { type: 'advance'; skill: SkillId }
  /** Spend an attribute point. */
  | { type: 'raise'; attribute: AttributeName }
  | { type: 'descend' }
  | { type: 'ascend' }
  | { type: 'wait' };

export type GameEvent =
  | { type: 'moved'; actorId: number; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'blocked'; actorId: number; x: number; y: number }
  | { type: 'terrainChanged'; x: number; y: number; from: Terrain; to: Terrain }
  | { type: 'resisted'; x: number; y: number }
  | { type: 'waited'; actorId: number }
  /** What the player can see has changed. */
  | { type: 'sightChanged' }
  /** A sound was made at `x`, `y`, carrying `reach` steps along open ground. */
  | { type: 'noise'; x: number; y: number; reach: number }
  /** A thing was thrown, and flew from one tile to another. */
  | { type: 'thrown'; item: Item; fromX: number; fromY: number; toX: number; toY: number }
  /** A thrown thing came to rest on a tile. */
  | { type: 'landed'; item: Item; x: number; y: number }
  /** A thrown vial broke where it struck, and what was in it is lost. */
  | { type: 'shattered'; item: Item; x: number; y: number }
  /** A charge burst, centred on `x`, `y`, reaching `radius` tiles each way. */
  | { type: 'blasted'; x: number; y: number; radius: number }
  /** The player struck something that had not noticed them. */
  | { type: 'ambushed'; defenderId: number }
  | { type: 'gainedLevel'; level: number }
  /** A skill has been used enough to be advanced. */
  | { type: 'skillReady'; skill: SkillId }
  | { type: 'skillAdvanced'; skill: SkillId; rank: number }
  | { type: 'attributeGrew'; attribute: AttributeName; to: number; chosen: boolean }
  /** A shapeshifter took another shape. */
  | { type: 'shifted'; actorId: number; kind: string; form: string }
  /** The player took up the glyph, and everything in the dungeon knows it. */
  | { type: 'glyphTaken' }
  /** The player got out of the dungeon with the glyph, and kept it. */
  | { type: 'escaped' }
  /** The gods that are not the player's were angered by the taking of the glyph, and each has sent a hunter. */
  | { type: 'godsAngered'; gods: GodId[] }
  /** The player's god spoke on their taking the glyph: it offers a `gift` for its return, or only demands it. */
  | { type: 'godSpoke'; god: GodId; gift: boolean }
  /** The player answered their god's offer. */
  | { type: 'bargained'; god: GodId; taken: boolean }
  /** At the way out, the player's god asked for the glyph. */
  | { type: 'glyphAsked'; god: GodId }
  /** The player gave the glyph to their god, and the run is won that way. */
  | { type: 'returned'; god: GodId }
  /** The player kept the glyph from their god, who has come `inPerson` to take it, or sent others. */
  | { type: 'defied'; god: GodId; inPerson: boolean }
  /** One actor struck at another. `x`, `y` is where the defender stands. */
  | {
    type: 'attacked';
    attackerId: number;
    attackerKind: string;
    defenderId: number;
    defenderKind: string;
    x: number;
    y: number;
    hit: boolean;
    damage: number;
  }
  | { type: 'died'; actorId: number; kind: string; x: number; y: number }
  | { type: 'pickedUp'; item: Item; letter: string; x: number; y: number }
  | { type: 'dropped'; item: Item; x: number; y: number }
  | { type: 'equipped'; item: Item; slot: 'weapon' | 'armour' }
  | { type: 'unequipped'; item: Item; slot: 'weapon' | 'armour' }
  /** A cursed thing would not come off. */
  | { type: 'stuck'; item: Item }
  /** A cursed thing was taken in hand or put on, and has fused to the player. */
  | { type: 'bound'; item: Item; slot: 'weapon' | 'armour' }
  /** A creature picked a thing up from where it stands. */
  | { type: 'taken'; actorId: number; kind: string; item: Item; x: number; y: number }
  /** A creature that died left a thing where it fell. */
  | { type: 'left'; item: Item; x: number; y: number }
  /** An ink was drunk or a page read. `amount` is how much, where the effect has a size. */
  | { type: 'used'; item: Item; effect: InkEffect | PageEffect; amount: number }
  /** The player learned what a kind of ink or page is. */
  | { type: 'identified'; kind: ItemId }
  /** What the player knows of the whole level changed at once, not just what is in sight. */
  | { type: 'levelRevealed' }
  /** The player was moved without walking: `moved` says where from and to. */
  | { type: 'whisked' }
  /** Someone stepped on a trap. `damage` is what it did to them, if it hurts. */
  | { type: 'sprung'; actorId: number; kind: string; trap: TrapId; x: number; y: number; damage: number }
  /** The player stepped over a trap they knew of without setting it off. */
  | { type: 'avoided'; trap: TrapId; x: number; y: number }
  /** Someone a trap has hold of strained against it, and is `freed` or isn't. */
  | { type: 'held'; actorId: number; kind: string; freed: boolean }
  /** A search turned something up: a trap, or a door or passage that had looked like wall. */
  | { type: 'found'; what: 'trap' | 'door' | 'passage'; x: number; y: number; trap?: TrapId }
  /** A search turned nothing up. */
  | { type: 'searched' }
  /** The player tried a door that is locked. */
  | { type: 'locked'; x: number; y: number }
  /** A door was kicked, and `broke` or held. */
  | { type: 'kicked'; x: number; y: number; broke: boolean }
  /** A trap was taken apart, or the attempt `failed`. */
  | { type: 'disarmed'; trap: TrapId; x: number; y: number; failed: boolean }
  /** The player began a meal, or `resumed` one left unfinished. */
  | { type: 'eating'; item: Item; resumed: boolean }
  /** The player finished a meal, with what it did to them beyond feeding them, if anything. `x`, `y` is where they ate it. */
  | { type: 'ate'; item: Item; x: number; y: number; effect?: RemainsEffect }
  /** Remains that had gone off made the player ill, and `tainted` ones were spat out. */
  | { type: 'sickened'; item: Item; x: number; y: number; tainted: boolean; damage: number }
  /** The player ate past what they could hold, and `survived` by bringing it up or did not. */
  | { type: 'choked'; item: Item; survived: boolean }
  /**
   * Something the player was in the middle of was broken off: a creature
   * came into view, something struck at them, or, at a meal, they are `full`.
   */
  | { type: 'interrupted'; what: 'eat' | 'dig'; by: 'seen' | 'attacked' | 'full' }
  /** How fed the player is changed. */
  | { type: 'hunger'; stage: HungerStage; from: HungerStage }
  /** The player passed out from hunger for that many turns. */
  | { type: 'fainted'; turns: number }
  /** Remains rotted away to nothing: on the floor at `x`, `y`, or `carried` in the pack. */
  | { type: 'rotted'; item: Item; x: number; y: number; carried: boolean }
  /**
   * The player prayed. `god` is who answered, if anyone did: they were
   * `ignored`, `laughed` at, `granted` what they needed (`fixed` says what),
   * found the god `pleased` with nothing to mend, or were `smitten`.
   */
  | {
    type: 'prayed';
    god?: GodId;
    outcome: 'ignored' | 'laughed' | 'granted' | 'pleased' | 'smitten';
    fixed?: 'health' | 'hunger';
  }
  /** A god took the player as a worshipper, who left `from` to go to it, if they had one. */
  | { type: 'joined'; god: GodId; from?: GodId }
  /** A thing was dropped on an altar, which showed how the gods regard it. */
  | { type: 'judged'; item: Item; x: number; y: number }
  /** A thing was offered on an altar: it was `accepted`, or was too `stale`, or went `unheeded` by a god not the player's. */
  | { type: 'offered'; item: Item; x: number; y: number; god: GodId; outcome: 'accepted' | 'stale' | 'unheeded' }
  /** A command that could not be carried out, and why. */
  | {
    type: 'refused';
    reason:
      | 'nothingHere' | 'handsFull' | 'notCarried' | 'wrongKind' | 'noTool' | 'notWorn' | 'notReady' | 'noPoints'
      | 'slant' | 'noDoor' | 'doorInUse' | 'noTrap' | 'cantDisarm' | 'noAltar' | 'mustAnswer' | 'barred';
  }
  /** The player arrived on another level, which replaces the one in view. */
  | { type: 'arrived'; depth: number; from: 'above' | 'below'; fell?: boolean }
  /** The player asked for stairs that are not underfoot. */
  | { type: 'noStairs'; direction: 'up' | 'down' }
  /** The player tried to leave the dungeon, which can't be done yet. */
  | { type: 'noWayOut' };

export type GameOptions = {
  /** Any 32-bit whole number. The same seed and commands always give the same game. */
  seed: number;
  /** The level to start on, for tests and measurements. A real game starts on 1. */
  depth?: number;
  /** Who to play. A human Vanguard, if nobody is chosen. */
  character?: Character;
};
