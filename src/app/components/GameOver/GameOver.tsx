import { creatureKind } from '../../../engine';
import { useGameSnapshot } from '../../GameContext';
import styles from './GameOver.module.scss';

type GameOverProps = {
  onNewRun: () => void;
};

/** What the player sees when the run has ended: how it went, and the way to another. */
export const GameOver = ({ onNewRun }: GameOverProps) => {
  const { killedBy, depth, kills } = useGameSnapshot();
  if (killedBy == null) return null;
  const killer = creatureKind(killedBy)?.name ?? 'something';

  return (
    <section className={styles.gameOver} aria-label='The run is over'>
      <p className={styles.epitaph}>
        Killed by {/^[aeiou]/.test(killer) ? 'an' : 'a'} {killer} on level {depth}, having ended {kills}{' '}
        {kills === 1 ? 'creature' : 'creatures'}.
      </p>
      <button type='button' onClick={onNewRun}>New run</button>
    </section>
  );
};
