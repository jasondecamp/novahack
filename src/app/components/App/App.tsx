import { useEffect, useState } from 'react';
import type { GameOptions, GameState } from '../../../engine';
import { defaultDisplay } from '../../display';
import { GameContext } from '../../GameContext';
import { createGameStore } from '../../gameStore';
import { dropSavedGame, keepSavedGame } from '../../savedGame';
import { useKeyMap } from '../../useKeyMap';
import { Display } from '../Display/Display';
import { GameOver } from '../GameOver/GameOver';
import { Inventory } from '../Inventory/Inventory';
import { KeyBindings } from '../KeyBindings/KeyBindings';
import { MapView } from '../MapView/MapView';
import { Messages } from '../Messages/Messages';
import { Status } from '../Status/Status';
import styles from './App.module.scss';

type AppProps = {
  /** The game to open with: the options for a new one, or a saved one to carry on. */
  game: GameOptions | GameState;
  /** The seed for the run after this one. */
  newSeed: () => number;
};

export const App = ({ game, newSeed }: AppProps) => {
  const [store, setStore] = useState(() => createGameStore(game));
  const [display, setDisplay] = useState(defaultDisplay);
  const [keyMap, setKeyMap] = useKeyMap();
  const [showKeys, setShowKeys] = useState(false);

  // The one save is written when the page is put away, not after every step:
  // a whole dungeon is too much to write that often. A run that has ended is
  // dropped at once, so death can't be undone by closing the page in time.
  useEffect(() => {
    const keep = () => keepSavedGame(store.getState());
    const whenHidden = () => {
      if (document.visibilityState === 'hidden') keep();
    };
    const unsubscribe = store.subscribe(() => {
      if (store.getSnapshot().killedBy != null) dropSavedGame();
    });
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', whenHidden);
    return () => {
      unsubscribe();
      window.removeEventListener('pagehide', keep);
      document.removeEventListener('visibilitychange', whenHidden);
    };
  }, [store]);

  const startNewRun = () => {
    dropSavedGame();
    setStore(createGameStore({ seed: newSeed() }));
  };

  return (
    <GameContext value={store}>
      <main className={styles.app}>
        <h1 className={styles.title}>NovaHack</h1>
        <div className={styles.play}>
          <MapView keyMap={keyMap} display={display} />
          <Inventory />
        </div>
        <Display settings={display} onChange={setDisplay} />
        <GameOver onNewRun={startNewRun} />
        <Messages />
        <Status />
        <p className={styles.help}>
          Click the map to play. Walk into a creature to attack it. Pick things up with the comma, and see
          the key bindings for what to do with them. Stairs lead down (&gt;) and back up (&lt;).
        </p>
        <button type='button' aria-expanded={showKeys} onClick={() => setShowKeys(!showKeys)}>
          {showKeys ? 'Hide key bindings' : 'Key bindings'}
        </button>
        {showKeys && <KeyBindings keyMap={keyMap} onChange={setKeyMap} />}
      </main>
    </GameContext>
  );
};
