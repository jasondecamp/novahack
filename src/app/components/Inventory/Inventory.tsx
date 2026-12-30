import { useState } from 'react';
import { useGameSnapshot, useGameStore } from '../../GameContext';
import { verbApplies, verbCommand } from '../../itemVerbs';
import { commandLabel, itemVerbs } from '../../keyMap';
import styles from './Inventory.module.scss';

const inUse = { weapon: 'in hand', armour: 'worn' } as const;

/**
 * What the player carries, always in view. Choosing a thing offers what can
 * be done with it: the same actions the verb keys give.
 */
export const Inventory = () => {
  const store = useGameStore();
  const { inventory, killedBy } = useGameSnapshot();
  const [chosen, setChosen] = useState<number | null>(null);

  return (
    <section className={styles.inventory} aria-label='Inventory'>
      <h2 className={styles.heading}>Carrying</h2>
      {inventory.length === 0 && <p className={styles.empty}>Nothing.</p>}
      <ul className={styles.items}>
        {inventory.map((item) => (
          <li key={item.id} className={styles.item}>
            <button
              type='button'
              className={styles.name}
              aria-expanded={chosen === item.id}
              onClick={() => setChosen(chosen === item.id ? null : item.id)}
            >
              <span className={styles.letter}>{item.letter}</span>
              <span>{item.name}{item.slot != null && ` (${inUse[item.slot]})`}</span>
            </button>
            {chosen === item.id && killedBy == null && (
              <span className={styles.actions}>
                {itemVerbs.filter((verb) => verbApplies(verb, item)).map((verb) => (
                  <button
                    key={verb}
                    type='button'
                    aria-label={`${commandLabel(verb)} ${item.name}`}
                    onClick={() => {
                      store.dispatch(verbCommand(verb, item));
                      setChosen(null);
                    }}
                  >
                    {commandLabel(verb)}
                  </button>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
