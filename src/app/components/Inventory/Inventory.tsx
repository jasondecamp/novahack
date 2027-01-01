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
};

/**
 * What the player carries, always in view: what is in hand and worn first,
 * then the rest, with things that are alike counted under one letter.
 * Choosing a thing offers what can be done with it: the same actions the
 * verb keys give.
 */
export const Inventory = ({ onVerb }: InventoryProps) => {
  const { inventory, ending } = useGameSnapshot();
  const [chosen, setChosen] = useState<number | null>(null);
  const inUse = inventory.filter((item) => item.slot != null);
  const rest = inventory.filter((item) => item.slot == null);

  const list = (items: readonly CarriedEntry[]) => (
    <ul className={styles.items}>
      {items.map((item) => (
        <li key={item.id} className={styles.item}>
          <button
            type='button'
            className={styles.name}
            aria-expanded={chosen === item.id}
            onClick={() => setChosen(chosen === item.id ? null : item.id)}
          >
            <span className={styles.letter}>{item.letter}</span>
            <span>
              {item.count > 1 && `${item.count} × `}
              {/* The one sanctioned inline style here: a thing's name is set as the thing is. */}
              <span style={{ fontWeight: item.weight }}>{item.name}</span>
              {item.slot != null && ` (${slotNotes[item.slot]})`}
            </span>
          </button>
          {chosen === item.id && (
            <span className={styles.actions}>
              {itemVerbs
                .filter((verb) => verbApplies(verb, item) && (ending == null || verb === 'inspect'))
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
  );

  return (
    <section className={styles.inventory} aria-label='Inventory'>
      {inUse.length > 0 && (
        <>
          <h2 className={styles.heading}>In use</h2>
          {list(inUse)}
        </>
      )}
      <h2 className={styles.heading}>Carrying</h2>
      {rest.length === 0 && <p className={styles.empty}>{inUse.length === 0 ? 'Nothing.' : 'Nothing else.'}</p>}
      {list(rest)}
    </section>
  );
};
