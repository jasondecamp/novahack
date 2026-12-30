// @vitest-environment node
import { createGame, getPlayer } from '../../engine';
import { renderText } from './renderText';

describe('renderText', () => {
  it('draws the level with the player over the floor', () => {
    const state = createGame({ seed: 1 });
    const player = getPlayer(state);
    player.x = 2;
    player.y = 1;
    const rows = renderText(state);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toBe('########################');
    expect(rows[1]).toBe('#.@....................#');
    expect(rows[3]).toBe('#.....##...............#');
  });

  it('leaves the state as it found it', () => {
    const state = createGame({ seed: 1 });
    const before = JSON.stringify(state);
    renderText(state);
    expect(JSON.stringify(state)).toBe(before);
  });
});
