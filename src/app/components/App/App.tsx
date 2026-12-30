import { useState } from 'react';
import { GameContext } from '../../GameContext';
import { createGameStore } from '../../gameStore';
import { useKeyMap } from '../../useKeyMap';
import { KeyBindings } from '../KeyBindings/KeyBindings';
import { MapView } from '../MapView/MapView';
import { Messages } from '../Messages/Messages';
import { Status } from '../Status/Status';
import styles from './App.module.scss';

type AppProps = {
  /** The seed of the game to play. */
  seed: number;
};

export const App = ({ seed }: AppProps) => {
  const [store] = useState(() => createGameStore({ seed }));
  const [keyMap, setKeyMap] = useKeyMap();
  const [showKeys, setShowKeys] = useState(false);

  return (
    <GameContext value={store}>
      <main className={styles.app}>
        <h1 className={styles.title}>NovaHack</h1>
        <MapView keyMap={keyMap} />
        <Messages />
        <Status />
        <p className={styles.help}>
          Click the map to play. Find the stairs (&gt;) and take them down.
        </p>
        <button type='button' aria-expanded={showKeys} onClick={() => setShowKeys(!showKeys)}>
          {showKeys ? 'Hide key bindings' : 'Key bindings'}
        </button>
        {showKeys && <KeyBindings keyMap={keyMap} onChange={setKeyMap} />}
      </main>
    </GameContext>
  );
};
