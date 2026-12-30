import type { RngState } from './rng';

export type Terrain = 'floor' | 'wall' | 'stairsDown';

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
  /** The character a view draws for this actor. */
  glyph: string;
  x: number;
  y: number;
  /** 100 is normal. An action takes less time the faster its actor is. */
  speed: number;
  /** The game time at which this actor may next act. */
  readyAt: number;
};

/**
 * The whole game, as plain data: it survives `JSON.stringify` and carries its
 * random streams with it, so saving, replaying, and syncing are one mechanism.
 */
export type GameState = {
  seed: number;
  /** A level's layout has a stream of its own, made when the level is. */
  streams: Record<'content' | 'play', RngState>;
  /** Game time elapsed. A normal action by a normal actor takes 100. */
  time: number;
  /** How far in the player is; the first level is 1. */
  depth: number;
  level: Level;
  actors: Actor[];
  playerId: number;
};

/** One step on the grid; -1, 0, or 1 on each axis. */
export type Step = -1 | 0 | 1;

export type Command =
  | { type: 'move'; dx: Step; dy: Step }
  | { type: 'dig'; dx: Step; dy: Step }
  | { type: 'descend' }
  | { type: 'wait' };

export type GameEvent =
  | { type: 'moved'; actorId: number; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'blocked'; actorId: number; x: number; y: number }
  | { type: 'terrainChanged'; x: number; y: number; from: Terrain; to: Terrain }
  | { type: 'resisted'; x: number; y: number }
  | { type: 'waited'; actorId: number }
  /** What the player can see has changed. */
  | { type: 'sightChanged' }
  /** The player arrived on a new level, which replaces the old one. */
  | { type: 'descended'; depth: number }
  | { type: 'noStairs' };

export type GameOptions = {
  /** Any 32-bit whole number. The same seed and commands always give the same game. */
  seed: number;
  /** The level to start on, for tests and measurements. A real game starts on 1. */
  depth?: number;
};
