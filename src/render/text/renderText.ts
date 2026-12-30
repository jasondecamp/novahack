import { terrainAt } from '../../engine';
import type { GameState, Terrain } from '../../engine';

const terrainGlyph: Record<Terrain, string> = { wall: '#', floor: '.' };

/** One row of the level as text, with actors drawn over the terrain. */
export const renderRow = (state: GameState, y: number) => {
  let row = '';
  for (let x = 0; x < state.level.width; x += 1) {
    const actor = state.actors.find((candidate) => candidate.x === x && candidate.y === y);
    row += actor?.glyph ?? terrainGlyph[terrainAt(state.level, x, y)];
  }
  return row;
};

/** The whole level as rows of text: the plainest view there is. */
export const renderText = (state: GameState) =>
  Array.from({ length: state.level.height }, (_, y) => renderRow(state, y));
