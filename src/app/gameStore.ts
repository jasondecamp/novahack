import { createGame, describeItem, getPlayer, itemKinds, itemLetters, step } from '../engine';
import type { Command, GameEvent, GameOptions, GameState, ItemClass } from '../engine';
import type { View } from '../render/view';
import { seenHere } from './inspect';
import { describeEvent } from './messages';

/** One thing the player carries, as the inventory panel shows it. */
export type CarriedEntry = {
  id: number;
  letter: string;
  /** What the player knows it as. */
  name: string;
  class: ItemClass;
  /** Where it is in use, if it is. */
  slot: 'weapon' | 'armour' | undefined;
};

/** The slow-changing part of the game that React renders. */
export type GameSnapshot = {
  seed: number;
  time: number;
  depth: number;
  hp: number;
  maxHp: number;
  kills: number;
  /** What the player carries, in the order of its letters. */
  inventory: readonly CarriedEntry[];
  /** The passing states the player is in. */
  states: readonly string[];
  /** What ended the run, once it has ended. */
  killedBy: string | undefined;
  /** The most recent messages, oldest first. */
  messages: readonly string[];
};

export type GameStore = {
  getSnapshot: () => GameSnapshot;
  subscribe: (listener: () => void) => () => void;
  dispatch: (command: Command) => void;
  /** Adds a line to the message log that no event in the game gave rise to. */
  say: (message: string) => void;
  /** Hands the game to a view, which draws it at once. Returns the detach. */
  attachView: (view: View) => () => void;
  /** The game itself, to be saved. Views and components read the snapshot instead. */
  getState: () => GameState;
};

const messageLimit = 5;

const letterOrder = (letter: string) => itemLetters.indexOf(letter);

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
      inventory: [...state.inventory]
        .sort((a, b) => letterOrder(a.letter) - letterOrder(b.letter))
        .map((item) => {
          let slot: CarriedEntry['slot'];
          if (state.equipped.weapon === item.id) slot = 'weapon';
          else if (state.equipped.armour === item.id) slot = 'armour';
          return { id: item.id, letter: item.letter, name: describeItem(item, state.lore), class: itemKinds[item.kind].class, slot };
        }),
      states: [
        ...(player.readyAt < state.effects.quickUntil ? ['Quick'] : []),
        ...(player.readyAt < state.effects.slowUntil ? ['Slow'] : []),
      ],
      killedBy: state.over?.killedBy,
      messages,
    };
  };
  let snapshot = snap([]);

  const publish = (events: readonly GameEvent[]) => {
    if (events.length === 0) return;
    const added = events
      .map((event) => describeEvent(event, state))
      .filter((message) => message != null);
    // On coming to stand somewhere, by any means, the player notices what lies there.
    const arrived = events.some((event) =>
      (event.type === 'moved' && event.actorId === state.playerId) || event.type === 'arrived');
    const here = arrived && state.over == null ? seenHere(state) : undefined;
    if (here != null) added.push(here);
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
    say: (message) => {
      snapshot = snap([...snapshot.messages, message].slice(-messageLimit));
      listeners.forEach((listener) => listener());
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
