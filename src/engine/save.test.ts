// @vitest-environment node
import { playCommands } from '../test/playCommands';
import { testRoom, withLevel } from '../test/withLevel';
import { createGame, step } from './game';
import { loadGame, saveGame } from './save';
import type { Command } from './types';

const waits = (count: number): Command[] => Array.from({ length: count }, () => ({ type: 'wait' }));

describe('saveGame and loadGame', () => {
  it('bring a game back exactly, kept levels and all', () => {
    const state = withLevel(createGame({ seed: 21 }), testRoom, 17, 6);
    step(state, { type: 'descend' });
    playCommands(state, waits(6));
    expect(Object.keys(state.floors)).toEqual(['1']);
    expect(loadGame(saveGame(state))).toEqual(state);
  });

  it('bring back a game that then plays on identically', () => {
    const played = createGame({ seed: 21 });
    playCommands(played, waits(10));
    const loaded = loadGame(saveGame(played));
    if (loaded == null) throw new Error('Expected the save to load.');
    expect(playCommands(loaded, waits(40))).toEqual(playCommands(played, waits(40)));
    expect(loaded).toEqual(played);
  });

  it('pack a level far smaller than plain JSON', () => {
    const state = createGame({ seed: 21, depth: 11 });
    expect(saveGame(state).length).toBeLessThan(JSON.stringify(state).length / 4);
  });

  it('give nothing for what is not a save, or is one from another version', () => {
    expect(loadGame('not a save')).toBeUndefined();
    expect(loadGame('{}')).toBeUndefined();
    const other = JSON.stringify({ ...(JSON.parse(saveGame(createGame({ seed: 1 }))) as object), version: 0 });
    expect(loadGame(other)).toBeUndefined();
  });
});
