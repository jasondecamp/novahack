import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { createTextView } from '../../../render/text/createTextView';
import { useGameStore } from '../../GameContext';
import { commandForKey } from '../../keys';
import styles from './MapView.module.scss';

/**
 * The map. React renders only its frame: the view inside draws the level and
 * keeps it current from the engine's events. Keys are heard only while the
 * map has focus, and only the ones that mean a command are consumed.
 */
export const MapView = () => {
  const store = useGameStore();
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (container.current == null) return undefined;
    const view = createTextView(container.current);
    const detach = store.attachView(view);
    return () => {
      detach();
      view.destroy();
    };
  }, [store]);

  const handleKeyDown = (event: KeyboardEvent) => {
    const command = commandForKey(event);
    if (command == null) return;
    event.preventDefault();
    store.dispatch(command);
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
