import { createGame, getPlayer, step } from '../engine';
import type { Command, GameEvent, GameOptions, GameState } from '../engine';
import type { View } from '../render/view';
import { describeEvent } from './messages';

/** The slow-changing part of the game that React renders. */
export type GameSnapshot = {
  seed: number;
  time: number;
  depth: number;
  hp: number;
  maxHp: number;
  kills: number;
  /** What ended the run, once it has ended. */
  killedBy: string | undefined;
  /** The most recent messages, oldest first. */
  messages: readonly string[];
};

export type GameStore = {
  getSnapshot: () => GameSnapshot;
  subscribe: (listener: () => void) => () => void;
  dispatch: (command: Command) => void;
  /** Hands the game to a view, which draws it at once. Returns the detach. */
  attachView: (view: View) => () => void;
  /** The game itself, to be saved. Views and components read the snapshot instead. */
  getState: () => GameState;
};

const messageLimit = 5;

const isState = (from: GameOptions | GameState): from is GameState => 'level' in from;

/**
 * Owns one game, started from options or carried on from a saved state. The
 * map never goes through React: each step's events go straight to the
 * attached views, and React hears only when the snapshot changes.
 */
export const createGameStore = (from: GameOptions | GameState): GameStore => {
  const state = isState(from) ? from : createGame(from);
  const views = new Set<View>();
  const listeners = new Set<() => void>();

  const snap = (messages: readonly string[]): GameSnapshot => {
    const player = getPlayer(state);
    return {
      seed: state.seed,
      time: state.time,
      depth: state.depth,
      hp: Math.max(0, player.hp),
      maxHp: player.maxHp,
      kills: state.kills,
      killedBy: state.over?.killedBy,
      messages,
    };
  };
  let snapshot = snap([]);

  const publish = (events: readonly GameEvent[]) => {
    if (events.length === 0) return;
    const added = events
      .map((event) => describeEvent(event, state.playerId))
      .filter((message) => message != null);
    snapshot = snap([...snapshot.messages, ...added].slice(-messageLimit));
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
    getState: () => state,
  };
};
