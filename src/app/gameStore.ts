import { createGame, step } from '../engine';
import type { Command, GameEvent, GameOptions } from '../engine';
import type { View } from '../render/view';
import { describeEvent } from './messages';

/** The slow-changing part of the game that React renders. */
export type GameSnapshot = {
  seed: number;
  time: number;
  depth: number;
  /** The most recent messages, oldest first. */
  messages: readonly string[];
};

export type GameStore = {
  getSnapshot: () => GameSnapshot;
  subscribe: (listener: () => void) => () => void;
  dispatch: (command: Command) => void;
  /** Hands the game to a view, which draws it at once. Returns the detach. */
  attachView: (view: View) => () => void;
};

const messageLimit = 5;

/**
 * Owns one game. The map never goes through React: each step's events go
 * straight to the attached views, and React hears only when the snapshot
 * (time, depth, and messages) changes.
 */
export const createGameStore = (options: GameOptions): GameStore => {
  const state = createGame(options);
  const views = new Set<View>();
  const listeners = new Set<() => void>();
  let snapshot: GameSnapshot = { seed: state.seed, time: state.time, depth: state.depth, messages: [] };

  const publish = (events: readonly GameEvent[]) => {
    const added = events.map(describeEvent).filter((message) => message != null);
    if (added.length === 0 && state.time === snapshot.time) return;
    snapshot = {
      seed: state.seed,
      time: state.time,
      depth: state.depth,
      messages: [...snapshot.messages, ...added].slice(-messageLimit),
    };
    listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch: (command) => {
      const events = step(state, command);
      views.forEach((view) => view.apply(state, events));
      publish(events);
    },
    attachView: (view) => {
      views.add(view);
      view.draw(state);
      return () => {
        views.delete(view);
      };
    },
  };
};
