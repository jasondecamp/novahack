import { useGameSnapshot } from '../../GameContext';
import styles from './Status.module.scss';

export const Status = () => {
  const { seed, time, depth, hp, maxHp, kills, states } = useGameSnapshot();

  return (
    <dl className={styles.status}>
      <div className={styles.item}>
        <dt>Health</dt>
        <dd>{hp} of {maxHp}</dd>
      </div>
      {states.length > 0 && (
        <div className={styles.item}>
          <dt>State</dt>
          <dd>{states.join(', ')}</dd>
        </div>
      )}
      <div className={styles.item}>
        <dt>Level</dt>
        <dd>{depth}</dd>
      </div>
      <div className={styles.item}>
        <dt>Kills</dt>
        <dd>{kills}</dd>
      </div>
      <div className={styles.item}>
        <dt>Time</dt>
        <dd>{time}</dd>
      </div>
      <div className={styles.item}>
        <dt>Seed</dt>
        <dd>{seed}</dd>
      </div>
    </dl>
  );
};
