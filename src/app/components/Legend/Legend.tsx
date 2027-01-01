import styles from './Legend.module.scss';

/**
 * How to read the map's type. The game never explains this as it is played;
 * this is here for whoever wants it spelled out.
 */
export const Legend = () => (
  <details className={styles.legend}>
    <summary>Reading the map</summary>
    <dl className={styles.list}>
      <dt className={styles.heavy}>Heavy, or thin</dt>
      <dd>A thing is heavier the better its quality, and thinner the worse.</dd>
      <dt>Floating</dt>
      <dd>A thing lying there, to be picked up.</dd>
      <dt className={styles.hollow}>Outlined</dt>
      <dd>The hollow are drawn with nothing inside.</dd>
      <dt className={styles.grey}>A grey creature</dt>
      <dd>It is asleep. A blow, a blast, or something dying nearby will wake it.</dd>
      <dt className={styles.faint}>Faint</dt>
      <dd>Somewhere you remember but can&apos;t see from here.</dd>
    </dl>
  </details>
);
