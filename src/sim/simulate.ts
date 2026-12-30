import { createGame, creatureKind, step } from '../engine';
import type { Command, GameState } from '../engine';
import { chooseCommand } from './bot';

export type RunOptions = {
  seed: number;
  /** The run stops, alive, on reaching this level. */
  goalDepth: number;
  /** The run stops, alive, after this many commands, in case the player gets stuck. */
  maxCommands: number;
};

export type RunResult = {
  seed: number;
  /** How the run ended: dead, at the goal, or out of commands. */
  outcome: 'died' | 'reachedGoal' | 'ranOut';
  /** The deepest level reached. */
  depth: number;
  commands: number;
  time: number;
  kills: number;
  /** The kind of creature that ended the run, if one did. */
  killedBy: string | undefined;
};

/** Plays one game to its end with a scripted player. */
export const runGame = (
  { seed, goalDepth, maxCommands }: RunOptions,
  choose: (state: GameState) => Command = chooseCommand,
): RunResult => {
  const state = createGame({ seed });
  let commands = 0;
  let deepest = state.depth;
  while (state.over == null && state.depth < goalDepth && commands < maxCommands) {
    step(state, choose(state));
    commands += 1;
    deepest = Math.max(deepest, state.depth);
  }
  let outcome: RunResult['outcome'] = 'ranOut';
  if (state.over != null) outcome = 'died';
  else if (state.depth >= goalDepth) outcome = 'reachedGoal';
  return {
    seed,
    outcome,
    depth: deepest,
    commands,
    time: state.time,
    kills: state.kills,
    killedBy: state.over?.killedBy,
  };
};

export type Summary = {
  games: number;
  died: number;
  reachedGoal: number;
  ranOut: number;
  /** The middle run's deepest level. */
  medianDepth: number;
  meanKills: number;
  /** How many runs ended on each level, by depth. */
  deathsByDepth: Record<number, number>;
  /** How many runs each kind of creature ended, most first. */
  killers: [name: string, runs: number][];
};

export const summarise = (results: readonly RunResult[]): Summary => {
  const depths = results.map((result) => result.depth).sort((a, b) => a - b);
  const deathsByDepth: Record<number, number> = {};
  const killers = new Map<string, number>();
  results.forEach((result) => {
    if (result.outcome !== 'died') return;
    deathsByDepth[result.depth] = (deathsByDepth[result.depth] ?? 0) + 1;
    const name = creatureKind(result.killedBy ?? '')?.name ?? 'something';
    killers.set(name, (killers.get(name) ?? 0) + 1);
  });
  const count = (outcome: RunResult['outcome']) => results.filter((result) => result.outcome === outcome).length;
  return {
    games: results.length,
    died: count('died'),
    reachedGoal: count('reachedGoal'),
    ranOut: count('ranOut'),
    medianDepth: depths[Math.floor(depths.length / 2)] ?? 0,
    meanKills: results.reduce((sum, result) => sum + result.kills, 0) / Math.max(1, results.length),
    deathsByDepth,
    killers: [...killers.entries()].sort((a, b) => b[1] - a[1]),
  };
};

export type SimulateOptions = {
  games: number;
  /** The first seed; the rest count up from it. */
  firstSeed: number;
  goalDepth: number;
  maxCommands: number;
};

/** Plays many games, one to a seed, and gathers how they went. */
export const simulate = ({ games, firstSeed, goalDepth, maxCommands }: SimulateOptions) => {
  const results = Array.from({ length: games }, (_, game) =>
    runGame({ seed: firstSeed + game, goalDepth, maxCommands }));
  return { results, summary: summarise(results) };
};
