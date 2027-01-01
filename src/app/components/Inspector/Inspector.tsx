import type { Inspection } from '../../inspect';
import styles from './Inspector.module.scss';

type InspectorProps = {
  inspection: Inspection | null;
};

/** What the player last looked at closely: a thing they carry, or a tile of the level. */
export const Inspector = ({ inspection }: InspectorProps) => (
  <section className={styles.inspector} aria-label='Inspecting' aria-live='polite'>
    <h2 className={styles.heading}>Inspecting</h2>
    {inspection == null ? (
      <p className={styles.empty}>Nothing. Press ; to look around, or i to look through what you carry.</p>
    ) : (
      <>
        <p className={styles.title}>{inspection.title}</p>
        {inspection.lines.map((line) => (
          <p key={line} className={styles.line}>{line}</p>
        ))}
      </>
    )}
  </section>
);
