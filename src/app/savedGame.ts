import { loadGame, saveGame } from '../engine';
import type { GameState } from '../engine';

const storageKey = 'novahack.save';

// Storage can be missing or refuse (a private window, blocked site data, a
// full quota), so the game must run without it; it just can't be resumed.

/**
 * Takes the saved game, if there is one. There is one save, and taking it
 * removes it: a run is resumed, never copied (docs/PLAN.md, "Death").
 */
export const takeSavedGame = (): GameState | undefined => {
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved == null) return undefined;
    window.localStorage.removeItem(storageKey);
    return loadGame(saved);
  } catch {
    return undefined;
  }
};

/** Keeps the game to be resumed. A run that is over is not kept. */
export const keepSavedGame = (state: GameState) => {
  try {
    if (state.over == null) window.localStorage.setItem(storageKey, saveGame(state));
    else window.localStorage.removeItem(storageKey);
  } catch {
    // The run goes on; it can't be resumed after this visit.
  }
};

export const dropSavedGame = () => {
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Nothing was kept.
  }
};
