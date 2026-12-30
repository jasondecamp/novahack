import { useState } from 'react';
import { GameContext } from '../../GameContext';
import { createGameStore } from '../../gameStore';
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

  return (
    <GameContext value={store}>
      <main className={styles.app}>
        <h1 className={styles.title}>NovaHack</h1>
        <MapView />
        <Messages />
        <Status />
        <p className={styles.help}>
          Click the map, then use the arrow keys or the number pad to move. Hold Shift to dig. Period waits.
        </p>
      </main>
    </GameContext>
  );
};
