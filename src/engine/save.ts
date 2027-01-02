import { terrainCodes } from './level';
import type { Floor, GameState, Level, Terrain } from './types';

/** Raised whenever a save written by an older build could no longer be read. */
export const saveVersion = 8;

const terrainOf = Object.fromEntries(
  Object.entries(terrainCodes).map(([terrain, code]) => [code, terrain]),
) as Record<string, Terrain>;

// A level is four long arrays, which as JSON run to hundreds of kilobytes.
// Packed as a character a tile they are a tenth of that.
type PackedLevel = {
  width: number; height: number; terrain: string; fixed: string; visible: string; seen: string;
  traps: Level['traps']; altars: Level['altars']; closed?: boolean;
};
type PackedFloor = Omit<Floor, 'level'> & { level: PackedLevel };

const packFlags = (flags: readonly boolean[]) => flags.map((flag) => (flag ? '1' : '0')).join('');
const unpackFlags = (flags: string) => [...flags].map((flag) => flag === '1');

const packLevel = (level: Level): PackedLevel => ({
  width: level.width,
  height: level.height,
  terrain: level.terrain.map((terrain) => terrainCodes[terrain]).join(''),
  fixed: packFlags(level.fixed),
  visible: packFlags(level.visible),
  seen: packFlags(level.seen),
  traps: level.traps,
  altars: level.altars,
  ...(level.closed === true ? { closed: true } : {}),
});

const unpackLevel = (level: PackedLevel): Level => ({
  width: level.width,
  height: level.height,
  terrain: [...level.terrain].map((code) => terrainOf[code] ?? 'wall'),
  fixed: unpackFlags(level.fixed),
  visible: unpackFlags(level.visible),
  seen: unpackFlags(level.seen),
  traps: level.traps,
  altars: level.altars,
  ...(level.closed === true ? { closed: true } : {}),
});

/** The whole game as text, to be kept and read back by `loadGame`. */
export const saveGame = (state: GameState): string => {
  const floors: Record<string, PackedFloor> = {};
  Object.entries(state.floors).forEach(([depth, floor]) => {
    floors[depth] = { ...floor, level: packLevel(floor.level) };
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
      floors[Number(depth)] = { ...floor, level: unpackLevel(floor.level) };
    });
    return { ...packed, level: unpackLevel(packed.level), floors };
  } catch {
    return undefined;
  }
};
