import { step } from '../engine';
import type { Command, GameEvent, GameState } from '../engine';

/** Plays `commands` in order and returns every event they produced. */
export const playCommands = (state: GameState, commands: readonly Command[]): GameEvent[] =>
  commands.flatMap((command) => step(state, command));
