import { useGameSnapshot } from '../../GameContext';
import styles from './Status.module.scss';

export const Status = () => {
  const { seed, time, depth } = useGameSnapshot();

  return (
    <dl className={styles.status}>
      <div className={styles.item}>
        <dt>Level</dt>
        <dd>{depth}</dd>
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
