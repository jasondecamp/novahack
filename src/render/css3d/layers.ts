import { terrainAt } from '../../engine';
import { itemGlyphAt, knowledgeOf } from '../text/renderText';
import type { GameState } from '../../engine';

/**
 * The flat surfaces a level is drawn as. Everything on one surface is one
 * block of text with one 3D transform (docs/PLAN.md, "Planes of text").
 */
export type Layer = 'floor' | 'top' | 'face';

/** A stretch of a row that is all blank, all in sight, or all remembered. */
export type LayerRun = { text: string; kind: 'blank' | 'lit' | 'remembered' };

const known = (state: GameState, x: number, y: number) => knowledgeOf(state, x, y).known;

const kindOf = (state: GameState, x: number, y: number): LayerRun['kind'] =>
  (knowledgeOf(state, x, y).lit ? 'lit' : 'remembered');

// What one tile shows on one surface, or a space if it shows nothing there.
const glyphAt = (state: GameState, layer: Layer, x: number, y: number) => {
  if (!known(state, x, y)) return ' ';
  const terrain = terrainAt(state.level, x, y);
  if (layer === 'floor') {
    if (terrain === 'wall') return ' ';
    const item = itemGlyphAt(state, x, y);
    if (item != null) return item;
    if (terrain === 'stairsDown') return '>';
    return terrain === 'stairsUp' ? '<' : '.';
  }
  if (terrain !== 'wall') return ' ';
  if (layer === 'top') return '#';
  // A wall shows its south face only where the player knows there is open
  // ground in front of it.
  return known(state, x, y + 1) && terrainAt(state.level, x, y + 1) !== 'wall' ? '#' : ' ';
};

/** One row of one surface, as the player knows it. */
export const layerRuns = (state: GameState, layer: Layer, y: number): LayerRun[] => {
  const runs: LayerRun[] = [];
  for (let x = 0; x < state.level.width; x += 1) {
    const text = glyphAt(state, layer, x, y);
    let kind: LayerRun['kind'] = 'blank';
    if (text !== ' ') kind = kindOf(state, x, y);
    const last = runs[runs.length - 1];
    if (last != null && last.kind === kind) last.text += text;
    else runs.push({ text, kind });
  }
  return runs;
};

export const layerText = (state: GameState, layer: Layer, y: number) =>
  layerRuns(state, layer, y).map((run) => run.text).join('');

/**
 * The side faces of walls along one boundary between columns: the line
 * between column `boundary - 1` and column `boundary`, read from north to
 * south. A wall shows a side face where the player knows there is open
 * ground beside it. On any one row at most one of the two columns can be
 * the wall, so a boundary is a single surface.
 */
export const sideRuns = (state: GameState, boundary: number): LayerRun[] => {
  const runs: LayerRun[] = [];
  for (let y = 0; y < state.level.height; y += 1) {
    let kind: LayerRun['kind'] = 'blank';
    for (const [wallX, openX] of [[boundary - 1, boundary], [boundary, boundary - 1]] as const) {
      if (
        known(state, wallX, y) && terrainAt(state.level, wallX, y) === 'wall' &&
        known(state, openX, y) && terrainAt(state.level, openX, y) !== 'wall'
      ) {
        kind = kindOf(state, wallX, y);
      }
    }
    const text = kind === 'blank' ? ' ' : '#';
    const last = runs[runs.length - 1];
    if (last != null && last.kind === kind) last.text += text;
    else runs.push({ text, kind });
  }
  return runs;
};

export const sideText = (state: GameState, boundary: number) =>
  sideRuns(state, boundary).map((run) => run.text).join('');
