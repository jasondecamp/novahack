import { useCallback, useState } from 'react';
import { defaultKeyMap, readKeyMap } from './keyMap';
import type { KeyMap } from './keyMap';

const storageKey = 'novahack.keyMap';

// Storage can be missing or refuse (a private window, blocked site data), so
// the bindings must work without it.
const load = (): KeyMap => {
  try {
    const saved = window.localStorage.getItem(storageKey);
    return (saved == null ? undefined : readKeyMap(JSON.parse(saved))) ?? defaultKeyMap();
  } catch {
    return defaultKeyMap();
  }
};

const save = (keyMap: KeyMap) => {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(keyMap));
  } catch {
    // The bindings still hold for this visit.
  }
};

/** The player's key bindings, remembered between visits. */
export const useKeyMap = () => {
  const [keyMap, setKeyMapState] = useState(load);
  const setKeyMap = useCallback((next: KeyMap) => {
    setKeyMapState(next);
    save(next);
  }, []);
  return [keyMap, setKeyMap] as const;
};
