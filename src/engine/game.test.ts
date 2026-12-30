// @vitest-environment node
import { playCommands } from '../test/playCommands';
import { createGame, getPlayer, step } from './game';
import { terrainAt } from './level';
import type { Command, GameState } from './types';

const route: Command[] = [
  { type: 'move', dx: 1, dy: 0 },
  { type: 'move', dx: 0, dy: 1 },
  { type: 'dig', dx: 1, dy: 0 },
  { type: 'wait' },
  { type: 'move', dx: -1, dy: -1 },
  { type: 'move', dx: 1, dy: 1 },
];

const placePlayer = (state: GameState, x: number, y: number) => {
  const player = getPlayer(state);
  player.x = x;
  player.y = y;
  return player;
};

describe('createGame', () => {
  it('builds the same game from the same seed', () => {
    expect(createGame({ seed: 1234 })).toEqual(createGame({ seed: 1234 }));
  });

  it('starts the player on open floor, in a place the seed decides', () => {
    const starts = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) {
      const state = createGame({ seed });
      const player = getPlayer(state);
      expect(terrainAt(state.level, player.x, player.y)).toBe('floor');
      starts.add(`${player.x},${player.y}`);
    }
    expect(starts.size).toBeGreaterThan(10);
  });
});

describe('step', () => {
  it('plays the same game from the same seed and commands', () => {
    const first = createGame({ seed: 77 });
    const second = createGame({ seed: 77 });
    expect(playCommands(first, route)).toEqual(playCommands(second, route));
    expect(first).toEqual(second);
  });

  it('continues identically after being saved and loaded partway', () => {
    const played = createGame({ seed: 77 });
    playCommands(played, route.slice(0, 3));
    const loaded = JSON.parse(JSON.stringify(played)) as GameState;
    expect(playCommands(loaded, route.slice(3))).toEqual(playCommands(played, route.slice(3)));
    expect(loaded).toEqual(played);
  });

  it('moves the player, reports it, and spends time', () => {
    const state = createGame({ seed: 1 });
    placePlayer(state, 1, 1);
    const events = step(state, { type: 'move', dx: 1, dy: 1 });
    expect(events).toEqual([{ type: 'moved', actorId: 1, fromX: 1, fromY: 1, toX: 2, toY: 2 }]);
    expect(getPlayer(state)).toMatchObject({ x: 2, y: 2 });
    expect(state.time).toBe(100);
  });

  it('stops at a wall without spending time', () => {
    const state = createGame({ seed: 1 });
    placePlayer(state, 1, 1);
    expect(step(state, { type: 'move', dx: -1, dy: 0 })).toEqual([{ type: 'blocked', actorId: 1, x: 0, y: 1 }]);
    expect(getPlayer(state)).toMatchObject({ x: 1, y: 1 });
    expect(state.time).toBe(0);
  });

  it('spends less time on an action the faster the actor is', () => {
    const state = createGame({ seed: 1 });
    placePlayer(state, 1, 1).speed = 200;
    step(state, { type: 'wait' });
    expect(state.time).toBe(50);
  });

  it('digs through a wall, which can then be walked', () => {
    const state = createGame({ seed: 1 });
    placePlayer(state, 5, 3);
    expect(step(state, { type: 'dig', dx: 1, dy: 0 })).toEqual([
      { type: 'terrainChanged', x: 6, y: 3, from: 'wall', to: 'floor' },
    ]);
    expect(terrainAt(state.level, 6, 3)).toBe('floor');
    expect(step(state, { type: 'move', dx: 1, dy: 0 })[0]).toMatchObject({ type: 'moved', toX: 6, toY: 3 });
  });

  it('cannot dig through the boundary of the level', () => {
    const state = createGame({ seed: 1 });
    placePlayer(state, 1, 1);
    expect(step(state, { type: 'dig', dx: 0, dy: -1 })).toEqual([{ type: 'resisted', x: 1, y: 0 }]);
    expect(terrainAt(state.level, 1, 0)).toBe('wall');
  });

  it('does nothing when asked to dig at open floor', () => {
    const state = createGame({ seed: 1 });
    placePlayer(state, 1, 1);
    expect(step(state, { type: 'dig', dx: 1, dy: 0 })).toEqual([]);
    expect(state.time).toBe(0);
  });
});
