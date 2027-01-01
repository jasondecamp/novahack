import type { Level, Terrain } from './types';

const terrainOf: Record<string, Terrain> = { '#': 'wall', '.': 'floor', '>': 'stairsDown', '<': 'stairsUp' };

/** A level of solid wall, for a generator to carve. Its outer boundary is fixed. */
export const createLevel = (width: number, height: number): Level => {
  const size = width * height;
  const level: Level = {
    width,
    height,
    terrain: Array.from({ length: size }, () => 'wall' as const),
    fixed: Array.from({ length: size }, () => false),
    visible: Array.from({ length: size }, () => false),
    seen: Array.from({ length: size }, () => false),
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) level.fixed[y * width + x] = true;
    }
  }
  return level;
};

/**
 * Builds a level from rows of `#`, `.`, `>`, and `<`. The edge of a level and its
 * stairs are among the things that can never be destroyed. A level drawn by
 * hand is closed: it holds what it is given and nothing more comes to it.
 */
export const parseLevel = (rows: readonly string[]): Level => {
  const level = createLevel(rows[0]?.length ?? 0, rows.length);
  rows.forEach((row, y) => {
    if (row.length !== level.width) throw new Error(`Row ${y} is ${row.length} wide, not ${level.width}.`);
    for (let x = 0; x < level.width; x += 1) {
      const tile = terrainOf[row.charAt(x)];
      if (tile == null) throw new Error(`Unknown tile '${row.charAt(x)}' at ${x},${y}.`);
      setTerrain(level, x, y, tile);
    }
  });
  level.closed = true;
  return level;
};

export const tileIndex = (level: Level, x: number, y: number) => y * level.width + x;

export const inBounds = (level: Level, x: number, y: number) =>
  x >= 0 && y >= 0 && x < level.width && y < level.height;

/** The terrain at a tile. Anything outside the level counts as wall. */
export const terrainAt = (level: Level, x: number, y: number): Terrain =>
  (inBounds(level, x, y) ? level.terrain[y * level.width + x] : undefined) ?? 'wall';

export const isFixed = (level: Level, x: number, y: number) =>
  (inBounds(level, x, y) ? level.fixed[y * level.width + x] : undefined) ?? true;

export const isVisible = (level: Level, x: number, y: number) =>
  (inBounds(level, x, y) ? level.visible[y * level.width + x] : undefined) ?? false;

/** Where a kind of terrain is on a level, if it is there at all. */
export const findTerrain = (level: Level, terrain: Terrain) => {
  const index = level.terrain.indexOf(terrain);
  return index < 0 ? undefined : { x: index % level.width, y: Math.floor(index / level.width) };
};

export const isSeen = (level: Level, x: number, y: number) =>
  (inBounds(level, x, y) ? level.seen[y * level.width + x] : undefined) ?? false;

/** Changes a tile. Stairs are fixed from the moment they are placed. */
export const setTerrain = (level: Level, x: number, y: number, terrain: Terrain) => {
  if (!inBounds(level, x, y)) return;
  level.terrain[y * level.width + x] = terrain;
  if (terrain === 'stairsDown' || terrain === 'stairsUp') level.fixed[y * level.width + x] = true;
};
