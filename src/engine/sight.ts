import { blocksWay, inBounds, terrainAt } from './level';
import type { Level } from './types';

/** How far the player sees, in tiles. */
export const sightRadius = 8;

// The four quadrants around the viewer, as the transform that maps a
// quadrant's own (depth, column) onto the level.
const quadrants = [
  (depth: number, column: number) => [column, -depth],
  (depth: number, column: number) => [depth, column],
  (depth: number, column: number) => [column, depth],
  (depth: number, column: number) => [-depth, column],
] as const;

/**
 * Works out what can be seen from a tile and records it on the level:
 * `visible` is replaced, and everything visible joins `seen`. Walls and shut
 * doors block sight and are themselves seen.
 *
 * This is symmetric shadowcasting: between two open tiles, each sees the
 * other or neither does, so nothing can watch the player from where the
 * player could not see it.
 */
export const lookFrom = (level: Level, originX: number, originY: number, radius = sightRadius) => {
  level.visible.fill(false);

  const reveal = (x: number, y: number) => {
    if (!inBounds(level, x, y)) return;
    level.visible[y * level.width + x] = true;
    level.seen[y * level.width + x] = true;
  };

  reveal(originX, originY);
  quadrants.forEach((toLevel) => {
    // A row of a quadrant, `depth` tiles out, between two slopes.
    const scan = (depth: number, start: number, end: number) => {
      if (depth > radius) return;
      let rowStart = start;
      let previousWasWall: boolean | undefined;
      const first = Math.floor(depth * start + 0.5);
      const last = Math.ceil(depth * end - 0.5);
      for (let column = first; column <= last; column += 1) {
        const [dx = 0, dy = 0] = toLevel(depth, column);
        const x = originX + dx;
        const y = originY + dy;
        const isWall = blocksWay(terrainAt(level, x, y));
        const inReach = dx * dx + dy * dy <= radius * radius;
        const isCentred = column >= depth * rowStart && column <= depth * end;
        if (inReach && (isWall || isCentred)) reveal(x, y);

        const slope = (2 * column - 1) / (2 * depth);
        if (previousWasWall === true && !isWall) rowStart = slope;
        if (previousWasWall === false && isWall) scan(depth + 1, rowStart, slope);
        previousWasWall = isWall;
      }
      if (previousWasWall === false) scan(depth + 1, rowStart, end);
    };
    scan(1, -1, 1);
  });
};
