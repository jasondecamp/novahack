import type { Floor, GameState, Level, Terrain } from './types';

/** Raised whenever a save written by an older build could no longer be read. */
export const saveVersion = 2;

const terrainCodes: Record<Terrain, string> = { wall: '#', floor: '.', stairsDown: '>', stairsUp: '<' };
const terrainOf = Object.fromEntries(
  Object.entries(terrainCodes).map(([terrain, code]) => [code, terrain]),
) as Record<string, Terrain>;

// A level is four long arrays, which as JSON run to hundreds of kilobytes.
// Packed as a character a tile they are a tenth of that.
type PackedLevel = { width: number; height: number; terrain: string; fixed: string; visible: string; seen: string };
type PackedFloor = { level: PackedLevel; actors: Floor['actors']; items: Floor['items'] };

const packFlags = (flags: readonly boolean[]) => flags.map((flag) => (flag ? '1' : '0')).join('');
const unpackFlags = (flags: string) => [...flags].map((flag) => flag === '1');

const packLevel = (level: Level): PackedLevel => ({
  width: level.width,
  height: level.height,
  terrain: level.terrain.map((terrain) => terrainCodes[terrain]).join(''),
  fixed: packFlags(level.fixed),
  visible: packFlags(level.visible),
  seen: packFlags(level.seen),
});

const unpackLevel = (level: PackedLevel): Level => ({
  width: level.width,
  height: level.height,
  terrain: [...level.terrain].map((code) => terrainOf[code] ?? 'wall'),
  fixed: unpackFlags(level.fixed),
  visible: unpackFlags(level.visible),
  seen: unpackFlags(level.seen),
});

/** The whole game as text, to be kept and read back by `loadGame`. */
export const saveGame = (state: GameState): string => {
  const floors: Record<string, PackedFloor> = {};
  Object.entries(state.floors).forEach(([depth, floor]) => {
    floors[depth] = { level: packLevel(floor.level), actors: floor.actors, items: floor.items };
  });
  return JSON.stringify({ version: saveVersion, state: { ...state, level: packLevel(state.level), floors } });
};

/**
 * Reads a game back from text. Gives nothing for text that isn't a save, or
 * is one from a build whose saves can no longer be read.
 */
export const loadGame = (text: string): GameState | undefined => {
  try {
    const saved = JSON.parse(text) as { version?: unknown; state?: Record<string, unknown> };
    if (saved.version !== saveVersion || saved.state == null) return undefined;
    const packed = saved.state as Omit<GameState, 'level' | 'floors'> & {
      level: PackedLevel;
      floors: Record<string, PackedFloor>;
    };
    const floors: GameState['floors'] = {};
    Object.entries(packed.floors).forEach(([depth, floor]) => {
      floors[Number(depth)] = { level: unpackLevel(floor.level), actors: floor.actors, items: floor.items };
    });
    return { ...packed, level: unpackLevel(packed.level), floors };
  } catch {
    return undefined;
  }
};
