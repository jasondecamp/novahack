import { isSeen, isVisible, itemGlyphs, itemKinds, terrainAt } from '../../engine';
import type { GameState, Terrain } from '../../engine';

const terrainGlyph: Record<Terrain, string> = { wall: '#', floor: '.', stairsDown: '>', stairsUp: '<' };

/** The character for the topmost thing lying on a tile, if anything lies there. */
export const itemGlyphAt = (state: GameState, x: number, y: number) => {
  let glyph: string | undefined;
  state.items.forEach((item) => {
    if (item.x === x && item.y === y) glyph = itemGlyphs[itemKinds[item.kind].class];
  });
  return glyph;
};

/** A stretch of a row that is all in sight, or all remembered. */
export type Run = { text: string; lit: boolean };

/**
 * One row of the level, as the player knows it. What they have never seen is
 * blank; what they remember shows its terrain and what lay on it; actors
 * show only in sight.
 */
export const renderRuns = (state: GameState, y: number): Run[] => {
  const runs: Run[] = [];
  for (let x = 0; x < state.level.width; x += 1) {
    const lit = isVisible(state.level, x, y);
    let glyph = ' ';
    if (lit || isSeen(state.level, x, y)) {
      const actor = lit ? state.actors.find((candidate) => candidate.x === x && candidate.y === y) : undefined;
      glyph = actor?.glyph ?? itemGlyphAt(state, x, y) ?? terrainGlyph[terrainAt(state.level, x, y)];
    }
    const last = runs[runs.length - 1];
    if (last != null && last.lit === lit) last.text += glyph;
    else runs.push({ text: glyph, lit });
  }
  return runs;
};

export const renderRow = (state: GameState, y: number) =>
  renderRuns(state, y).map((run) => run.text).join('');

/** The whole level as rows of text: the plainest view there is. */
export const renderText = (state: GameState) =>
  Array.from({ length: state.level.height }, (_, y) => renderRow(state, y));
