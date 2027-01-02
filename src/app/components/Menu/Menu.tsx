import type { Ref } from 'react';
import type { MenuEntry, MenuGroup } from '../../menus';
import styles from './Menu.module.scss';

/** One thing a key does in a menu, shown along its foot. */
export type MenuHint = {
  /** The key, as the player would name it. */
  keys: string;
  does: string;
  /** What choosing the hint with the pointer does. Without it, the hint is only told. */
  act?: () => void;
};

type MenuProps = {
  title: string;
  /** What there is to say before the list, if anything. */
  lines?: readonly string[];
  groups: readonly MenuGroup[];
  hints: readonly MenuHint[];
  onEntry: (entry: MenuEntry) => void;
  ref?: Ref<HTMLDivElement>;
};

/**
 * A menu laid over the map: a question, the things it could be answered with
 * under a heading for each kind, and the keys that answer it. The map keeps
 * the keyboard, so the menu takes no focus of its own; choosing with the
 * pointer does what the key would.
 */
export const Menu = ({ title, lines = [], groups, hints, onEntry, ref }: MenuProps) => (
  // Pressing on the menu must not take the keyboard from the map, which would end the question.
  <div ref={ref} className={styles.menu} role='dialog' aria-label={title} onMouseDown={(event) => event.preventDefault()}>
    <h2 className={styles.title}>{title}</h2>
    {lines.map((line) => (
      <p key={line} className={styles.line}>{line}</p>
    ))}
    {groups.map((group) => (
      <section key={group.heading} className={styles.group}>
        <h3 className={styles.heading}>{group.heading}</h3>
        <ul className={styles.entries}>
          {group.entries.map((entry) => {
            const count = entry.count > 1 ? `${entry.count} × ` : '';
            const note = entry.note == null ? '' : ` (${entry.note})`;
            return (
              <li key={entry.key}>
                <button
                  type='button'
                  className={styles.entry}
                  aria-label={`${entry.key} ${count}${entry.name}${note}`}
                  aria-pressed={entry.ticked}
                  onClick={() => onEntry(entry)}
                >
                  <span className={styles.key}>{entry.key}</span>
                  {entry.ticked != null && <span className={styles.key}>{entry.ticked ? `[${entry.part ?? 'x'}]` : '[ ]'}</span>}
                  <span>
                    {count}
                    {/* The one sanctioned inline style here: a thing's name is set as the thing is. */}
                    <span style={{ fontWeight: entry.weight }}>{entry.name}</span>
                    {note}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    ))}
    <ul className={styles.hints}>
      {hints.map((hint) => (
        <li key={hint.does}>
          {hint.act == null ? (
            <span className={styles.hint}>
              <span className={styles.key}>{hint.keys}</span> {hint.does}
            </span>
          ) : (
            <button type='button' className={styles.hint} aria-label={`${hint.keys} ${hint.does}`} onClick={hint.act}>
              <span className={styles.key}>{hint.keys}</span> {hint.does}
            </button>
          )}
        </li>
      ))}
    </ul>
  </div>
);
