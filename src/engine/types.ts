import type { CarriedItem, InkEffect, Item, ItemId, Lore, PageEffect } from './items';
import type { RngState } from './rng';

export type Terrain = 'floor' | 'wall' | 'stairsDown' | 'stairsUp';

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
};

/** A level the player has left, kept as it was, with the creatures and things still on it. */
export type Floor = {
  level: Level;
  actors: Actor[];
  items: Item[];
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
  /** What the player knows of inks and pages. */
  lore: Lore;
  /** Passing states of the player, each by the game time at which it ends. */
  effects: { quickUntil: number; slowUntil: number };
  /** The levels the player has left, by depth. Nothing on them moves until the player returns. */
  floors: Record<number, Floor>;
  playerId: number;
  nextActorId: number;
  nextItemId: number;
  /** How many creatures the player has killed. */
  kills: number;
  /** Set when the run has ended, with the kind of creature that ended it. */
  over?: { killedBy: string };
};

/** One step on the grid; -1, 0, or 1 on each axis. */
export type Step = -1 | 0 | 1;

export type Command =
  /** Walk a step, or attack whoever stands there. */
  | { type: 'move'; dx: Step; dy: Step }
  | { type: 'dig'; dx: Step; dy: Step }
  | { type: 'pickUp' }
  /** The item commands name what they act on by its id. */
  | { type: 'drop'; item: number }
  | { type: 'drink'; item: number }
  | { type: 'read'; item: number }
  | { type: 'wield'; item: number }
  | { type: 'wear'; item: number }
  | { type: 'takeOff'; item: number }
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
  /** An ink was drunk or a page read. `amount` is how much, where the effect has a size. */
  | { type: 'used'; item: Item; effect: InkEffect | PageEffect; amount: number }
  /** The player learned what a kind of ink or page is. */
  | { type: 'identified'; kind: ItemId }
  /** What the player knows of the whole level changed at once, not just what is in sight. */
  | { type: 'levelRevealed' }
  /** The player was moved without walking: `moved` says where from and to. */
  | { type: 'whisked' }
  /** A command that could not be carried out, and why. */
  | { type: 'refused'; reason: 'nothingHere' | 'handsFull' | 'notCarried' | 'wrongKind' | 'noTool' | 'notWorn' }
  /** The player arrived on another level, which replaces the one in view. */
  | { type: 'arrived'; depth: number; from: 'above' | 'below' }
  /** The player asked for stairs that are not underfoot. */
  | { type: 'noStairs'; direction: 'up' | 'down' }
  /** The player tried to leave the dungeon, which can't be done yet. */
  | { type: 'noWayOut' };

export type GameOptions = {
  /** Any 32-bit whole number. The same seed and commands always give the same game. */
  seed: number;
  /** The level to start on, for tests and measurements. A real game starts on 1. */
  depth?: number;
};
