import type { GameEvent, GameState } from '../engine';

/**
 * A view of the game. It reads state and events and never changes them, so
 * any number of views can show one game, and one can replace another.
 */
export type View = {
  /** Draw the whole of `state` from scratch. */
  draw: (state: GameState) => void;
  /** Bring the view up to date after a step, given the events it produced. */
  apply: (state: GameState, events: readonly GameEvent[]) => void;
  /** Remove everything the view added. */
  destroy: () => void;
};
