import { getPlayer, parseLevel, refreshSight } from '../engine';
import type { GameState } from '../engine';

/** A plain room for tests that need to know exactly where the walls are. */
export const testRoom: readonly string[] = [
  '########################',
  '#......................#',
  '#......................#',
  '#.....##...............#',
  '#.....##.......#####...#',
  '#..............#...#...#',
  '#..............#.>.#...#',
  '#..............#####...#',
  '#......................#',
  '########################',
];

/** Swaps the game's level for one drawn in text, with the player at `x`, `y`. */
export const withLevel = (state: GameState, rows: readonly string[], x: number, y: number) => {
  state.level = parseLevel(rows);
  const player = getPlayer(state);
  player.x = x;
  player.y = y;
  refreshSight(state);
  return state;
};
