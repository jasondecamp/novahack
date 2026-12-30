import type { RngState, StreamName } from './rng';

export type Terrain = 'floor' | 'wall';

/**
 * One level of the dungeon. `terrain` and `fixed` are row by row, `width`
 * tiles to a row. Terrain can change during play; a `fixed` tile is one a rule
 * has designated indestructible.
 */
export type Level = {
  width: number;
  height: number;
  terrain: Terrain[];
  fixed: boolean[];
};

export type Actor = {
  id: number;
  /** The character a view draws for this actor. */
  glyph: string;
  x: number;
  y: number;
  /** 100 is normal. An action takes less time the faster its actor is. */
  speed: number;
};

/**
 * The whole game, as plain data: it survives `JSON.stringify` and carries its
 * random streams with it, so saving, replaying, and syncing are one mechanism.
 */
export type GameState = {
  seed: number;
  streams: Record<StreamName, RngState>;
  /** Game time elapsed. A normal action by a normal actor takes 100. */
  time: number;
  level: Level;
  actors: Actor[];
  playerId: number;
};

/** One step on the grid; -1, 0, or 1 on each axis. */
export type Step = -1 | 0 | 1;

export type Command =
  | { type: 'move'; dx: Step; dy: Step }
  | { type: 'dig'; dx: Step; dy: Step }
  | { type: 'wait' };

export type GameEvent =
  | { type: 'moved'; actorId: number; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'blocked'; actorId: number; x: number; y: number }
  | { type: 'terrainChanged'; x: number; y: number; from: Terrain; to: Terrain }
  | { type: 'resisted'; x: number; y: number }
  | { type: 'waited'; actorId: number };

export type GameOptions = {
  /** Any 32-bit whole number. The same seed and commands always give the same game. */
  seed: number;
};
