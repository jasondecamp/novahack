// @vitest-environment node
import { playCommands } from '../test/playCommands';
import { testRoom, withLevel } from '../test/withLevel';
import { createGame, getPlayer, step } from './game';
import { generateLevel } from './generate';
import { isVisible, terrainAt } from './level';
import type { Command, GameState } from './types';

const route: Command[] = [
  { type: 'move', dx: 1, dy: 0 },
  { type: 'move', dx: 0, dy: 1 },
  { type: 'dig', dx: 1, dy: 0 },
  { type: 'wait' },
  { type: 'move', dx: -1, dy: -1 },
  { type: 'move', dx: 1, dy: 1 },
];

const inRoom = (x: number, y: number) => withLevel(createGame({ seed: 1 }), testRoom, x, y);

describe('createGame', () => {
  it('builds the same game from the same seed', () => {
    expect(createGame({ seed: 1234 })).toEqual(createGame({ seed: 1234 }));
  });

  it('starts the player on open floor, seeing where they stand', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const state = createGame({ seed });
      const player = getPlayer(state);
      expect(terrainAt(state.level, player.x, player.y)).toBe('floor');
      expect(isVisible(state.level, player.x, player.y)).toBe(true);
    }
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
    const state = inRoom(1, 1);
    const events = step(state, { type: 'move', dx: 1, dy: 1 });
    expect(events).toEqual([
      { type: 'moved', actorId: 1, fromX: 1, fromY: 1, toX: 2, toY: 2 },
      { type: 'sightChanged' },
    ]);
    expect(getPlayer(state)).toMatchObject({ x: 2, y: 2 });
    expect(state.time).toBe(100);
  });

  it('stops at a wall without spending time', () => {
    const state = inRoom(1, 1);
    expect(step(state, { type: 'move', dx: -1, dy: 0 })).toEqual([{ type: 'blocked', actorId: 1, x: 0, y: 1 }]);
    expect(getPlayer(state)).toMatchObject({ x: 1, y: 1 });
    expect(state.time).toBe(0);
  });

  it('spends less time on an action the faster the actor is', () => {
    const state = inRoom(1, 1);
    getPlayer(state).speed = 200;
    step(state, { type: 'wait' });
    expect(state.time).toBe(50);
  });

  it('digs through a wall, which can then be walked and seen through', () => {
    const state = inRoom(14, 5);
    expect(isVisible(state.level, 17, 5)).toBe(false);
    expect(step(state, { type: 'dig', dx: 1, dy: 0 })).toEqual([
      { type: 'terrainChanged', x: 15, y: 5, from: 'wall', to: 'floor' },
      { type: 'sightChanged' },
    ]);
    expect(isVisible(state.level, 17, 5)).toBe(true);
    expect(step(state, { type: 'move', dx: 1, dy: 0 })[0]).toMatchObject({ type: 'moved', toX: 15, toY: 5 });
  });

  it('cannot dig through the boundary of the level', () => {
    const state = inRoom(1, 1);
    expect(step(state, { type: 'dig', dx: 0, dy: -1 })).toEqual([{ type: 'resisted', x: 1, y: 0 }]);
    expect(terrainAt(state.level, 1, 0)).toBe('wall');
  });

  it('does nothing when asked to dig at open floor', () => {
    const state = inRoom(1, 1);
    expect(step(state, { type: 'dig', dx: 1, dy: 0 })).toEqual([]);
    expect(state.time).toBe(0);
  });
});

describe('stairs', () => {
  it('takes no time to look for stairs that are not there', () => {
    const state = inRoom(1, 1);
    expect(step(state, { type: 'descend' })).toEqual([{ type: 'noStairs' }]);
    expect(state.depth).toBe(1);
    expect(state.time).toBe(0);
  });

  it('leads down to the next level, which the seed and depth alone decide', () => {
    const state = inRoom(17, 6);
    expect(step(state, { type: 'descend' })).toEqual([{ type: 'descended', depth: 2 }]);
    const below = generateLevel(1, 2);
    expect(state.depth).toBe(2);
    expect(state.level.terrain).toEqual(below.level.terrain);
    expect(getPlayer(state)).toMatchObject({ x: below.startX, y: below.startY });
    expect(isVisible(state.level, below.startX, below.startY)).toBe(true);
    expect(state.time).toBe(100);
  });
});

describe('the scheduler', () => {
  const withOther = (speed: number) => {
    const state = inRoom(1, 1);
    state.actors.push({ id: 2, glyph: 'a', x: 5, y: 8, speed, readyAt: 0 });
    return state;
  };
  const turnsOf = (state: GameState, actorId: number, commands: number) => {
    let turns = 0;
    for (let command = 0; command < commands; command += 1) {
      turns += step(state, { type: 'wait' }).filter((event) => event.type === 'waited' && event.actorId === actorId).length;
    }
    return turns;
  };

  it('gives an actor twice as fast as the player two turns to each of theirs', () => {
    expect(turnsOf(withOther(200), 2, 10)).toBe(20);
  });

  it('gives an actor half as fast one turn to every two', () => {
    expect(turnsOf(withOther(50), 2, 10)).toBe(5);
  });

  it('gives no one a turn when the player does nothing', () => {
    const state = withOther(200);
    expect(step(state, { type: 'move', dx: -1, dy: 0 })).toEqual([{ type: 'blocked', actorId: 1, x: 0, y: 1 }]);
    expect(state.actors[1]?.readyAt).toBe(0);
  });

  it('lets no actor fall behind the clock', () => {
    const state = withOther(130);
    playCommands(state, Array.from({ length: 25 }, () => ({ type: 'wait' as const })));
    expect(state.time).toBe(2500);
    expect(state.actors[1]?.readyAt).toBeGreaterThanOrEqual(state.time);
  });
});
