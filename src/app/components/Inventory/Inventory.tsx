import { useState } from 'react';
import { useGameSnapshot } from '../../GameContext';
import type { CarriedEntry } from '../../gameStore';
import { verbApplies } from '../../itemVerbs';
import { commandLabel, itemVerbs } from '../../keyMap';
import type { ItemVerb } from '../../keyMap';
import styles from './Inventory.module.scss';

const slotNotes = { weapon: 'in hand', armour: 'worn' } as const;

type InventoryProps = {
  /** Carries out a verb on a thing, as the verb's key would once told which. */
  onVerb: (verb: ItemVerb, item: CarriedEntry) => void;
  /** Looks closely at a thing, which takes no turn. */
  onInspect: (item: CarriedEntry) => void;
};

/**
 * What the player has in hand and on, always in view. The rest of what they
 * carry is in the pack's menu. Choosing a thing offers what can be done with
 * it: the same actions the verb keys give.
 */
export const Inventory = ({ onVerb, onInspect }: InventoryProps) => {
  const { inventory, ending } = useGameSnapshot();
  const [chosen, setChosen] = useState<number | null>(null);
  const inUse = inventory.filter((item) => item.slot != null);
  const packed = inventory.length - inUse.length;

  return (
    <section className={styles.inventory} aria-label='In use'>
      <h2 className={styles.heading}>In use</h2>
      {inUse.length === 0 && <p className={styles.empty}>Nothing held or worn.</p>}
      <ul className={styles.items}>
        {inUse.map((item) => (
          <li key={item.id} className={styles.item}>
            <button
              type='button'
              className={styles.name}
              aria-expanded={chosen === item.id}
              onClick={() => setChosen(chosen === item.id ? null : item.id)}
            >
              <span className={styles.letter}>{item.letter}</span>
              <span>
                {/* The one sanctioned inline style here: a thing's name is set as the thing is. */}
                <span style={{ fontWeight: item.weight }}>{item.name}</span>
                {item.slot != null && ` (${slotNotes[item.slot]})`}
              </span>
            </button>
            {chosen === item.id && (
              <span className={styles.actions}>
                <button
                  type='button'
                  aria-label={`Inspect ${item.name}`}
                  onClick={() => {
                    onInspect(item);
                    setChosen(null);
                  }}
                >
                  Inspect
                </button>
                {itemVerbs
                  .filter((verb) => ending == null && verbApplies(verb, item))
                  .map((verb) => (
                    <button
                      key={verb}
                      type='button'
                      aria-label={`${commandLabel(verb)} ${item.name}`}
                      onClick={() => {
                        onVerb(verb, item);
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
      <p className={styles.empty}>
        {packed === 0 ? 'Nothing else carried.' : `${packed} more in the pack.`} Press i to look through it.
      </p>
    </section>
  );
};
