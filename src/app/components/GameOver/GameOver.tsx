import { useState } from 'react';
import { useGameSnapshot } from '../../GameContext';
import { killerName } from '../../gameStore';
import styles from './GameOver.module.scss';

type GameOverProps = {
  onNewRun: () => void;
  /** Cheat mode: go back to how the level was on arriving. */
  onRestartLevel: () => void;
};

/**
 * What the player sees when the run has ended: how it went, and the way to
 * another. Death, and only death, also offers cheat mode, with its price
 * spelled out before it is taken.
 */
export const GameOver = ({ onNewRun, onRestartLevel }: GameOverProps) => {
  const { ending, depth, kills, cheated } = useGameSnapshot();
  const [considering, setConsidering] = useState(false);
  if (ending == null) return null;
  const creatures = `${kills} ${kills === 1 ? 'creature' : 'creatures'}`;

  return (
    <section className={styles.gameOver} aria-label='The run is over'>
      <p className={styles.epitaph}>
        {ending.outcome === 'won' && `You escaped with the glyph, having ended ${creatures}.`}
        {ending.outcome === 'died' && `Killed by ${killerName(ending.killedBy)} on level ${depth}, having ended ${creatures}.`}
        {ending.outcome === 'abandoned' && `You gave up on level ${depth}, having ended ${creatures}.`}
        {cheated && ' This run used cheat mode.'}
      </p>
      <div className={styles.actions}>
        <button type='button' onClick={onNewRun}>New run</button>
        {ending.outcome === 'died' && !considering && (
          <button type='button' onClick={() => setConsidering(true)}>Restart this level…</button>
        )}
      </div>
      {ending.outcome === 'died' && considering && (
        <div className={styles.warning} role='alertdialog' aria-label='Cheat mode'>
          <p>
            Restarting the level is cheat mode. The level goes back to how it was when you arrived, and this run is
            marked as a cheat for good: the mark can never be removed, and the run can never earn certain achievements.
          </p>
          <div className={styles.actions}>
            <button type='button' onClick={onRestartLevel}>Restart the level and mark this run</button>
            <button type='button' onClick={() => setConsidering(false)}>No, stay dead</button>
          </div>
        </div>
      )}
    </section>
  );
};
