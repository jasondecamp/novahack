import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { bindKey, commandIds, commandLabel, defaultKeyMap, keyLabel, keyOf, unbindKey, viKeyMap } from '../../keyMap';
import type { CommandId, KeyMap } from '../../keyMap';
import styles from './KeyBindings.module.scss';

type KeyBindingsProps = {
  keyMap: KeyMap;
  onChange: (keyMap: KeyMap) => void;
};

/**
 * The settings for keys: every command with the keys bound to it. A key can
 * be removed, and "Add key" binds the next key pressed. Two presets replace
 * the whole map.
 */
export const KeyBindings = ({ keyMap, onChange }: KeyBindingsProps) => {
  const [listeningFor, setListeningFor] = useState<CommandId | null>(null);

  const handleKeyDown = (event: KeyboardEvent, id: CommandId) => {
    if (listeningFor !== id) return;
    event.preventDefault();
    if (event.code === 'Escape') {
      setListeningFor(null);
      return;
    }
    const key = keyOf(event);
    if (key == null) return;
    onChange(bindKey(keyMap, id, key));
    setListeningFor(null);
  };

  return (
    <section className={styles.keyBindings} aria-label='Key bindings'>
      <div className={styles.presets}>
        <button type='button' onClick={() => onChange(defaultKeyMap())}>Use arrows and number pad</button>
        <button type='button' onClick={() => onChange(viKeyMap())}>Use vi keys</button>
      </div>
      <ul className={styles.commands}>
        {commandIds.map((id) => (
          <li key={id} className={styles.command}>
            <span className={styles.label}>{commandLabel(id)}</span>
            <span className={styles.keys}>
              {keyMap[id].map((key) => (
                <button
                  key={key}
                  type='button'
                  className={styles.key}
                  aria-label={`Remove ${keyLabel(key)} from ${commandLabel(id)}`}
                  onClick={() => onChange(unbindKey(keyMap, key))}
                >
                  {keyLabel(key)} ×
                </button>
              ))}
              <button
                type='button'
                aria-label={`Add key for ${commandLabel(id)}`}
                onClick={() => setListeningFor(listeningFor === id ? null : id)}
                onKeyDown={(event) => handleKeyDown(event, id)}
                onBlur={() => setListeningFor((current) => (current === id ? null : current))}
              >
                {listeningFor === id ? 'Press a key…' : 'Add key'}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};
