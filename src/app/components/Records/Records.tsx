import type { RunRecord } from '../../records';
import styles from './Records.module.scss';

type RecordsProps = {
  records: readonly RunRecord[];
};

/** The runs that have ended on this browser, newest first. */
export const Records = ({ records }: RecordsProps) => (
  <section className={styles.records} aria-label='Past runs'>
    <h2 className={styles.heading}>Past runs</h2>
    {records.length === 0 ? (
      <p className={styles.empty}>None yet.</p>
    ) : (
      <ol className={styles.list}>
        {records.map((record) => (
          <li key={record.endedAt} className={styles.record}>
            <span className={styles.who}>
              {record.name}, {record.race} {record.role}, level {record.level}
            </span>
            <span>{record.ending}. {record.kills} {record.kills === 1 ? 'kill' : 'kills'}.</span>
            {record.cheated && <span className={styles.mark}>Cheat mode</span>}
          </li>
        ))}
      </ol>
    )}
  </section>
);
