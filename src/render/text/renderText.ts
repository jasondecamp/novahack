import { altarAt, apparent, getPlayer, isSeen, isVisible, itemGlyphs, itemKinds, terrainAt, trapAt } from '../../engine';
import type { GameState, Terrain } from '../../engine';

// The hidden is drawn as the wall it looks like, which `apparent` sees to.
const terrainGlyph: Record<Terrain, string> = {
  wall: '#', floor: '.', stairsDown: '>', stairsUp: '<',
  doorway: '.', doorOpen: "'", doorClosed: '+', doorLocked: '+', hiddenDoor: '#', hiddenPassage: '#',
};

/** The mark of a trap the player knows of, on a tile. */
const trapGlyphAt = (state: GameState, x: number, y: number) =>
  (trapAt(state.level, x, y)?.found === true ? '^' : undefined);

/** The mark of an altar, on a tile. */
const altarGlyphAt = (state: GameState, x: number, y: number) =>
  (altarAt(state.level, x, y) != null ? '_' : undefined);

/** The character for the topmost thing lying on a tile, if anything lies there. */
export const itemGlyphAt = (state: GameState, x: number, y: number) => {
  let glyph: string | undefined;
  state.items.forEach((item) => {
    if (item.x === x && item.y === y) glyph = itemGlyphs[itemKinds[item.kind].class];
  });
  return glyph;
};

/**
 * What the player knows of a tile. When the run is over the whole level is
 * laid bare, and all of it but the tile the player died on is as faint as a
 * memory: `known` everywhere, `lit` only there.
 */
export const knowledgeOf = (state: GameState, x: number, y: number) => {
  const inSight = isVisible(state.level, x, y);
  const seen = inSight || isSeen(state.level, x, y);
  if (state.over == null) return { known: seen, lit: inSight, over: false, was: undefined };
  const player = getPlayer(state);
  // What the player knew of the tile when they died, for a view that shows the change.
  let was: 'inSight' | 'remembered' | 'unknown' = 'unknown';
  if (inSight) was = 'inSight';
  else if (seen) was = 'remembered';
  return { known: true, lit: player.x === x && player.y === y, over: true, was };
};

/** A stretch of a row that is all in sight, or all remembered. */
export type Run = { text: string; lit: boolean };

/**
 * One row of the level, as the player knows it. What they have never seen is
 * blank; what they remember shows its terrain and what lay on it; actors
 * show only in sight. Once the run is over, everything shows.
 */
export const renderRuns = (state: GameState, y: number): Run[] => {
  const runs: Run[] = [];
  for (let x = 0; x < state.level.width; x += 1) {
    const { known, lit, over } = knowledgeOf(state, x, y);
    let glyph = ' ';
    if (known) {
      const actor = lit || over ? state.actors.find((candidate) => candidate.x === x && candidate.y === y) : undefined;
      glyph = actor?.glyph ?? itemGlyphAt(state, x, y) ?? trapGlyphAt(state, x, y) ?? altarGlyphAt(state, x, y)
        ?? terrainGlyph[apparent(terrainAt(state.level, x, y))];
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
