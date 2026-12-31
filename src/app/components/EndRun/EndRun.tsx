import { useState } from 'react';
import { useGameSnapshot } from '../../GameContext';
import styles from './EndRun.module.scss';

type EndRunProps = {
  onEnd: () => void;
};

/**
 * The way to give a run up at any time. It asks first, since a run that is
 * ended is recorded as given up and can't be taken up again.
 */
export const EndRun = ({ onEnd }: EndRunProps) => {
  const { ending } = useGameSnapshot();
  const [asking, setAsking] = useState(false);
  if (ending != null) return null;

  if (!asking) return <button type='button' onClick={() => setAsking(true)}>End this run…</button>;
  return (
    <div className={styles.confirm} role='alertdialog' aria-label='End this run'>
      <p>End this run? It will be recorded as given up, and you will make a new character.</p>
      <button type='button' onClick={onEnd}>End the run</button>
      <button type='button' onClick={() => setAsking(false)}>Keep playing</button>
    </div>
  );
};
