import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { createTextView } from '../../../render/text/createTextView';
import { useGameStore } from '../../GameContext';
import { commandFor, commandIdForKey, keyOf } from '../../keyMap';
import type { KeyMap } from '../../keyMap';
import styles from './MapView.module.scss';

type MapViewProps = {
  keyMap: KeyMap;
};

/**
 * The map. React renders only its frame: the view inside draws the level and
 * keeps it current from the engine's events. Keys are heard only while the
 * map has focus, and only the ones bound to a command are consumed.
 */
export const MapView = ({ keyMap }: MapViewProps) => {
  const store = useGameStore();
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (container.current == null) return undefined;
    const view = createTextView(container.current, { rememberedClass: styles.remembered });
    const detach = store.attachView(view);
    return () => {
      detach();
      view.destroy();
    };
  }, [store]);

  const handleKeyDown = (event: KeyboardEvent) => {
    const key = keyOf(event);
    const id = key == null ? undefined : commandIdForKey(keyMap, key);
    if (id == null) return;
    event.preventDefault();
    store.dispatch(commandFor(id));
  };

  return (
    <div
      ref={container}
      className={styles.map}
      role='application'
      aria-label='Dungeon map'
      tabIndex={0}
      onKeyDown={handleKeyDown}
    />
  );
};
