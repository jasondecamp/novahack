// @vitest-environment node
import { createGame } from '../../engine';
import { addCreature, placeItem, testRoom, withLevel } from '../../test/withLevel';
import { renderRuns, renderText } from './renderText';

describe('renderText', () => {
  it('draws what is in sight, with the player over the floor', () => {
    const rows = renderText(withLevel(createGame({ seed: 1 }), testRoom, 2, 1));
    expect(rows).toHaveLength(10);
    expect(rows[0]?.startsWith('#####')).toBe(true);
    expect(rows[1]?.startsWith('#.@....')).toBe(true);
  });

  it('leaves blank what has never been seen', () => {
    const rows = renderText(withLevel(createGame({ seed: 1 }), testRoom, 2, 1));
    expect(rows[5]?.charAt(17)).toBe(' ');
    expect(rows[8]?.charAt(22)).toBe(' ');
  });

  it('shows remembered terrain as its own run, apart from what is in sight', () => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, 2, 1);
    withLevel(state, testRoom, 21, 8);
    state.level.seen[1 * state.level.width + 2] = true;
    const runs = renderRuns(state, 1);
    expect(runs.some((run) => !run.lit && run.text.includes('.'))).toBe(true);
    expect(runs.some((run) => run.lit)).toBe(true);
  });

  it('lays the whole level bare once the run is over, all of it faint but where the player fell', () => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, 2, 1);
    addCreature(state, 'hollowWolf', 17, 5);
    placeItem(state, 'shortSword', 21, 8);
    expect(renderText(state)[5]?.charAt(17)).toBe(' ');

    state.over = { outcome: 'died', killedBy: 'hollowWolf' };
    const rows = renderText(state);
    expect(rows[5]?.charAt(17)).toBe('d');
    expect(rows[8]?.charAt(21)).toBe(')');
    expect(rows.join('')).not.toContain(' ');
    const lit = rows.flatMap((_, y) => renderRuns(state, y).filter((run) => run.lit));
    expect(lit).toEqual([{ text: '@', lit: true }]);
  });

  it('leaves the state as it found it', () => {
    const state = createGame({ seed: 1 });
    const before = JSON.stringify(state);
    renderText(state);
    expect(JSON.stringify(state)).toBe(before);
  });
});
