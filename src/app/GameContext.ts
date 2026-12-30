import { createContext, useContext, useSyncExternalStore } from 'react';
import type { GameSnapshot, GameStore } from './gameStore';

export const GameContext = createContext<GameStore | null>(null);

export const useGameStore = (): GameStore => {
  const store = useContext(GameContext);
  if (store == null) throw new Error('This component needs a GameContext provider.');
  return store;
};

/** The game's snapshot. It changes when time passes or a message arrives, not per tile. */
export const useGameSnapshot = (): GameSnapshot => {
  const store = useGameStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
};
