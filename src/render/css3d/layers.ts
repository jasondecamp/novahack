import { altarAt, apparent, isSolid, terrainAt, trapAt } from '../../engine';
import { knowledgeOf } from '../text/renderText';
import type { GameState } from '../../engine';

/**
 * The flat surfaces a level is drawn as. Everything on one surface is one
 * block of text with one 3D transform (docs/PLAN.md, "Planes of text").
 */
export type Layer = 'floor' | 'top' | 'face';

/**
 * A stretch of a row that is all of one kind: blank, in sight, or
 * remembered. Once the run is over there are two more, both as faint as a
 * memory: `dimmed` was in sight when the player died, and `revealed` is what
 * they never found. `x` is the column the stretch starts at. `mark` names
 * what sets the stretch's type apart, if anything: a weight (`w700`), a
 * `trap`, the `dot` of an empty tile, or a door's sill, which runs across
 * the row (`sill-across`) or along the column (`sill-along`).
 */
export type LayerRun = {
  text: string;
  kind: 'blank' | 'lit' | 'remembered' | 'dimmed' | 'revealed';
  x: number;
  mark?: string;
};

const known = (state: GameState, x: number, y: number) => knowledgeOf(state, x, y).known;

const kindOf = (state: GameState, x: number, y: number): LayerRun['kind'] => {
  const { lit, was } = knowledgeOf(state, x, y);
  if (lit) return 'lit';
  if (was === 'inSight') return 'dimmed';
  return was === 'unknown' ? 'revealed' : 'remembered';
};

type Mark = { text: string; mark?: string };

const blank: Mark = { text: ' ' };

// The dot of an empty tile. A full stop sits on the line, low in its tile,
// so it is marked for the view to raise to the middle.
const dot: Mark = { text: '.', mark: 'dot' };

// Every wall is set alike, whether or not it can be broken: a level reads as
// one piece of type, and a heavier wall here and there read as a fault.
const wall: Mark = { text: '#' };

// What stands up from the floor on a tile, as the player knows it: a wall,
// or nothing. What is hidden looks like the wall it is hidden in. A door is
// not part of any surface: the view stands it in its doorway, where it can move.
const standing = (state: GameState, x: number, y: number): Mark | undefined =>
  (apparent(terrainAt(state.level, x, y)) === 'wall' ? wall : undefined);

// What one tile shows on one surface, or a space if it shows nothing there.
const glyphAt = (state: GameState, layer: Layer, x: number, y: number): Mark => {
  if (!known(state, x, y)) return blank;
  const terrain = apparent(terrainAt(state.level, x, y));
  const stands = standing(state, x, y);
  if (layer === 'floor') {
    // Things are not part of the floor: they float over it, each an element of its own.
    if (stands != null) return blank;
    if (terrain === 'stairsDown') return { text: '>', mark: 'w700' };
    if (terrain === 'stairsUp') return { text: '<', mark: 'w700' };
    if (trapAt(state.level, x, y)?.found === true) return { text: '^', mark: 'trap' };
    if (altarAt(state.level, x, y) != null) return { text: '_', mark: 'w700' };
    if (terrain !== 'doorOpen' && terrain !== 'doorClosed') return dot;
    // A dot is an empty tile. A door's has its sill instead, from wall to
    // wall through the middle of it: a space that is not a blank, so that it
    // can be given a colour.
    const across = isSolid(terrainAt(state.level, x - 1, y)) && isSolid(terrainAt(state.level, x + 1, y));
    return { text: '\u00a0', mark: across ? 'sill-across' : 'sill-along' };
  }
  if (stands == null) return blank;
  if (layer === 'top') return stands;
  // A wall shows its south face only where the player knows there is open
  // ground in front of it.
  return known(state, x, y + 1) && standing(state, x, y + 1) == null ? stands : blank;
};

/** One row of one surface, as the player knows it. */
export const layerRuns = (state: GameState, layer: Layer, y: number): LayerRun[] => {
  const runs: LayerRun[] = [];
  for (let x = 0; x < state.level.width; x += 1) {
    const { text, mark } = glyphAt(state, layer, x, y);
    let kind: LayerRun['kind'] = 'blank';
    if (text !== ' ') kind = kindOf(state, x, y);
    const last = runs[runs.length - 1];
    if (last != null && last.kind === kind && last.mark === mark) last.text += text;
    else runs.push({ text, kind, x, mark });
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
    let face = blank;
    for (const [wallX, openX] of [[boundary - 1, boundary], [boundary, boundary - 1]] as const) {
      const stands = known(state, wallX, y) ? standing(state, wallX, y) : undefined;
      if (stands != null && known(state, openX, y) && standing(state, openX, y) == null) {
        kind = kindOf(state, wallX, y);
        face = stands;
      }
    }
    const { text, mark } = face;
    const last = runs[runs.length - 1];
    if (last != null && last.kind === kind && last.mark === mark) last.text += text;
    // Along a side face a stretch runs north to south, so it starts at a row.
    else runs.push({ text, kind, x: y, mark });
  }
  return runs;
};

export const sideText = (state: GameState, boundary: number) =>
  sideRuns(state, boundary).map((run) => run.text).join('');
