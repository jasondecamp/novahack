import type { Level, Terrain } from './types';

const terrainOf: Record<string, Terrain> = { '#': 'wall', '.': 'floor' };

/**
 * Builds a level from rows of `#` and `.`. Its outer boundary is fixed: the
 * edge of a level is one of the things that can never be destroyed.
 */
export const parseLevel = (rows: readonly string[]): Level => {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const terrain: Terrain[] = [];
  const fixed: boolean[] = [];
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`Row ${y} is ${row.length} wide, not ${width}.`);
    for (let x = 0; x < width; x += 1) {
      const tile = terrainOf[row.charAt(x)];
      if (tile == null) throw new Error(`Unknown tile '${row.charAt(x)}' at ${x},${y}.`);
      terrain.push(tile);
      fixed.push(x === 0 || y === 0 || x === width - 1 || y === height - 1);
    }
  });
  return { width, height, terrain, fixed };
};

export const inBounds = (level: Level, x: number, y: number) =>
  x >= 0 && y >= 0 && x < level.width && y < level.height;

/** The terrain at a tile. Anything outside the level counts as wall. */
export const terrainAt = (level: Level, x: number, y: number): Terrain =>
  (inBounds(level, x, y) ? level.terrain[y * level.width + x] : undefined) ?? 'wall';

export const isFixed = (level: Level, x: number, y: number) =>
  (inBounds(level, x, y) ? level.fixed[y * level.width + x] : undefined) ?? true;

export const setTerrain = (level: Level, x: number, y: number, terrain: Terrain) => {
  if (inBounds(level, x, y)) level.terrain[y * level.width + x] = terrain;
};
