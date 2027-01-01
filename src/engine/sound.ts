import { canStride, inBounds, isShut, isSolid, terrainAt, tileIndex } from './level';
import type { Level, Terrain } from './types';

/**
 * How far the sound of each kind of action carries, in steps along open
 * ground. Sound goes round walls, not through them, so a creature two tiles
 * away behind a wall may be a long way off by ear.
 */
export const loudness = {
  /** A step. Stealth quietens it. */
  step: 6,
  /** Picking up, dropping, drinking, reading, or changing what is worn or held. Stealth quietens it. */
  handle: 3,
  /** A creature dying. It wakes the sleeping. */
  death: 8,
  /** A blow struck, whoever struck it, or a door kicked. */
  fight: 10,
  /** Breaking a wall with a tool. */
  dig: 14,
  /** A charge bursting. */
  blast: 30,
} as const;

/** The quietest a quietened action gets. */
const leastNoise = 1;

/** A shut door takes this many steps off how far a sound carries past it. */
const muffle = 5;

/** How far an action that stealth quietens carries, for someone of that rank in it. */
export const quietened = (reach: number, stealth: number) => Math.max(leastNoise, reach - stealth);

/**
 * What a shut door costs to get past, in steps beyond the one that enters
 * it, or a negative number if there is no getting past it.
 */
export type DoorCost = (door: Terrain) => number;

/** Sound gets through a shut door, the weaker for it. */
export const muffled: DoorCost = () => muffle;

/**
 * How many steps along open ground each tile is from a place, for every
 * tile within `reach` steps. A tile further off, or walled away, is -1.
 * Nothing passes a doorway at a slant, and a shut door costs what `shut`
 * says it does: by default, what it costs a sound. Stops early once it has
 * reached `until`, if that is given.
 */
export const stepsFrom = (
  level: Level,
  x: number,
  y: number,
  reach: number,
  until?: { x: number; y: number },
  shut: DoorCost = muffled,
): number[] => {
  const steps = new Array<number>(level.width * level.height).fill(-1);
  if (!inBounds(level, x, y)) return steps;
  const goal = until == null ? -1 : tileIndex(level, until.x, until.y);
  const start = tileIndex(level, x, y);
  steps[start] = 0;
  // A shut door makes some steps longer than others, so tiles wait in the
  // list for the number of steps they were reached in.
  const edges: number[][] = [[start]];
  for (let taken = 0; taken <= reach; taken += 1) {
    for (const tile of edges[taken] ?? []) {
      if (steps[tile] !== taken) continue;
      if (tile === goal) return steps;
      const tx = tile % level.width;
      const ty = Math.floor(tile / level.width);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const terrain = terrainAt(level, tx + dx, ty + dy);
          if (isSolid(terrain) || !canStride(level, tx, ty, tx + dx, ty + dy)) continue;
          const extra = isShut(terrain) ? shut(terrain) : 0;
          const cost = taken + 1 + extra;
          const index = tileIndex(level, tx + dx, ty + dy);
          const had = steps[index] ?? -1;
          if (extra < 0 || cost > reach || (had !== -1 && had <= cost)) continue;
          steps[index] = cost;
          (edges[cost] ??= []).push(index);
        }
      }
    }
  }
  return steps;
};
