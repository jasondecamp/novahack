import { inBounds, terrainAt, tileIndex } from './level';
import type { Level } from './types';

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
  /** A blow struck, whoever struck it. */
  fight: 10,
  /** Breaking a wall with a tool. */
  dig: 14,
  /** A charge bursting. */
  blast: 30,
} as const;

/** The quietest a quietened action gets. */
const leastNoise = 1;

/** How far an action that stealth quietens carries, for someone of that rank in it. */
export const quietened = (reach: number, stealth: number) => Math.max(leastNoise, reach - stealth);

/**
 * How many steps along open ground each tile is from a place, for every
 * tile within `reach` steps. A tile further off, or walled away, is -1.
 * Stops early once it has reached `until`, if that is given.
 */
export const stepsFrom = (
  level: Level,
  x: number,
  y: number,
  reach: number,
  until?: { x: number; y: number },
): number[] => {
  const steps = new Array<number>(level.width * level.height).fill(-1);
  if (!inBounds(level, x, y)) return steps;
  const goal = until == null ? -1 : tileIndex(level, until.x, until.y);
  steps[tileIndex(level, x, y)] = 0;
  let edge = [tileIndex(level, x, y)];
  for (let taken = 1; taken <= reach && edge.length > 0; taken += 1) {
    const next: number[] = [];
    for (const tile of edge) {
      const tx = tile % level.width;
      const ty = Math.floor(tile / level.width);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const index = tileIndex(level, tx + dx, ty + dy);
          if (terrainAt(level, tx + dx, ty + dy) === 'wall' || steps[index] !== -1) continue;
          steps[index] = taken;
          if (index === goal) return steps;
          next.push(index);
        }
      }
    }
    edge = next;
  }
  return steps;
};
