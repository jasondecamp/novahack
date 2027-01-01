// @vitest-environment node
import { createGame, getPlayer, step, terrainAt } from '../engine';
import { addCreature, testRoom, withLevel } from '../test/withLevel';
import { chooseCommand, createBot } from './bot';
import { runGame, simulate, summarise } from './simulate';

describe('the scripted player', () => {
  it('attacks a creature beside it', () => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, 1, 1);
    addCreature(state, 'hollowRat', 2, 2);
    expect(chooseCommand(state)).toEqual({ type: 'move', dx: 1, dy: 1 });
  });

  it('goes to fight a creature it can see, even one that will not come to it', () => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, 1, 1);
    const placeholder = addCreature(state, 'husk', 5, 1);
    for (let turn = 0; turn < 3; turn += 1) step(state, chooseCommand(state));
    expect(getPlayer(state)).toMatchObject({ x: 4, y: 1 });
    expect(chooseCommand(state)).toEqual({ type: 'move', dx: 1, dy: 0 });
    expect(placeholder).toMatchObject({ x: 5, y: 1 });
  });

  it('finds stairs it has not seen and takes them', () => {
    // The stairs are walled in, so it has to dig nothing: this room's are reached by exploring.
    const state = createGame({ seed: 12 });
    state.actors = [getPlayer(state)];
    const bot = createBot();
    for (let turn = 0; turn < 600 && state.depth === 1; turn += 1) step(state, bot(state));
    expect(state.depth).toBe(2);
  });

  it('takes the stairs when it stands on them', () => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, 17, 6);
    expect(terrainAt(state.level, 17, 6)).toBe('stairsDown');
    expect(chooseCommand(state)).toEqual({ type: 'descend' });
  });
});

describe('runGame', () => {
  it('plays a game to its end, the same way every time', () => {
    const options = { seed: 5, goalDepth: 10, maxCommands: 5000 };
    const result = runGame(options);
    expect(result).toEqual(runGame(options));
    expect(result.outcome).not.toBe('ranOut');
    expect(result.depth).toBeGreaterThanOrEqual(1);
    expect(result.commands).toBeGreaterThan(0);
  }, 30000);

  it('stops alive at the goal, or when it runs out of commands', () => {
    expect(runGame({ seed: 5, goalDepth: 1, maxCommands: 100 })).toMatchObject({ outcome: 'reachedGoal', commands: 0 });
    expect(runGame({ seed: 5, goalDepth: 10, maxCommands: 3 })).toMatchObject({ outcome: 'ranOut', commands: 3 });
  });

  it('plays whatever policy it is given', () => {
    const result = runGame({ seed: 5, goalDepth: 10, maxCommands: 50 }, () => ({ type: 'wait' }));
    expect(result).toMatchObject({ depth: 1, commands: 50, kills: 0 });
  });
});

describe('simulate', () => {
  // A small run, as a check that whole games play through: no crash, and no
  // scripted player left pacing. It says nothing about balance.
  it('plays one game to a seed and never gets stuck', () => {
    const { results, summary } = simulate({ games: 10, firstSeed: 100, goalDepth: 6, maxCommands: 8000 });
    expect(results.map((result) => result.seed)).toEqual(Array.from({ length: 10 }, (_, game) => 100 + game));
    expect(summary.games).toBe(10);
    expect(summary.died + summary.reachedGoal + summary.ranOut).toBe(10);
    expect(summary.ranOut).toBe(0);
  }, 30000);

  it('sums up how the games went', () => {
    const run = { seed: 1, commands: 10, time: 1000, kills: 2 };
    const summary = summarise([
      { ...run, outcome: 'died', depth: 3, killedBy: 'hollowGiant' },
      { ...run, outcome: 'died', depth: 3, killedBy: 'hollowGiant' },
      { ...run, outcome: 'died', depth: 5, killedBy: 'voidbug' },
      { ...run, outcome: 'reachedGoal', depth: 10, killedBy: undefined, kills: 6 },
    ]);
    expect(summary).toEqual({
      games: 4,
      died: 3,
      won: 0,
      reachedGoal: 1,
      ranOut: 0,
      medianDepth: 5,
      meanKills: 3,
      deathsByDepth: { 3: 2, 5: 1 },
      killers: [['hollow giant', 2], ['voidbug', 1]],
    });
  });
});
