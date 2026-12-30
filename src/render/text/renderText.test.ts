// @vitest-environment node
import { createGame } from '../../engine';
import { testRoom, withLevel } from '../../test/withLevel';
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

  it('leaves the state as it found it', () => {
    const state = createGame({ seed: 1 });
    const before = JSON.stringify(state);
    renderText(state);
    expect(JSON.stringify(state)).toBe(before);
  });
});
