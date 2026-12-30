import classNames from 'classnames';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createCss3dView } from '../../../render/css3d/createCss3dView';
import type { Css3dOptions, Css3dView } from '../../../render/css3d/createCss3dView';
import { createTextView } from '../../../render/text/createTextView';
import type { View } from '../../../render/view';
import type { DisplaySettings } from '../../display';
import { useGameSnapshot, useGameStore } from '../../GameContext';
import { verbApplies, verbCommand, verbNothing, verbQuestion } from '../../itemVerbs';
import { commandFor, commandIdForKey, isItemVerb, keyOf } from '../../keyMap';
import type { ItemVerb, KeyMap } from '../../keyMap';
import { ringColours, roleColours } from '../../palette';
import { raceGlyphs } from '../../races';
import styles from './MapView.module.scss';

type MapViewProps = {
  keyMap: KeyMap;
  display: DisplaySettings;
};

const css3dOptions = (display: DisplaySettings): Css3dOptions => ({
  glyph: raceGlyphs[display.race],
  ...roleColours[display.role][display.ground],
  ring: ringColours[display.god][display.ground],
  invisible: display.invisible,
  dark: display.ground === 'dark',
});

// What each kind of colour-blindness does to colour, as a matrix an SVG
// filter applies to the finished map.
const visionMatrices = {
  protanopia: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
  deuteranopia: '0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0',
  tritanopia: '0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0',
} as const;

/**
 * The map. React renders only its frame: the view inside draws the level and
 * keeps it current from the engine's events. Keys are heard only while the
 * map has focus, and only the ones bound to a command are consumed.
 */
export const MapView = ({ keyMap, display }: MapViewProps) => {
  const store = useGameStore();
  const { inventory } = useGameSnapshot();
  // A verb that has been asked for and is waiting to be told which item.
  const [asking, setAsking] = useState<ItemVerb | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const css3d = useRef<Css3dView | null>(null);
  const options = useRef(display);
  const { renderer } = display;

  useEffect(() => {
    options.current = display;
    css3d.current?.setOptions(css3dOptions(display));
  }, [display]);

  useEffect(() => {
    if (container.current == null) return undefined;
    let view: View;
    if (renderer === '3d') {
      css3d.current = createCss3dView(container.current, css3dOptions(options.current));
      view = css3d.current;
    } else {
      view = createTextView(container.current, { rememberedClass: styles.remembered });
    }
    const detach = store.attachView(view);
    return () => {
      detach();
      view.destroy();
      css3d.current = null;
    };
  }, [store, renderer]);

  const choices = asking == null ? [] : inventory.filter((item) => verbApplies(asking, item));

  const handleKeyDown = (event: KeyboardEvent) => {
    // While a verb waits, the next key is the letter of the item it is for,
    // whatever that key is bound to otherwise. Escape, or any key that is
    // not one of the letters on offer, lets the verb go.
    if (asking != null) {
      if (keyOf(event) == null) return;
      event.preventDefault();
      const item = choices.find((choice) => choice.letter === event.key);
      if (item != null) store.dispatch(verbCommand(asking, item));
      setAsking(null);
      return;
    }

    const key = keyOf(event);
    const id = key == null ? undefined : commandIdForKey(keyMap, key);
    if (id == null) return;
    event.preventDefault();
    const command = commandFor(id);
    if (command != null) store.dispatch(command);
    else if (id === 'zoomIn') css3d.current?.zoomBy(1);
    else if (id === 'zoomOut') css3d.current?.zoomBy(-1);
    else if (isItemVerb(id)) {
      if (inventory.some((item) => verbApplies(id, item))) setAsking(id);
      else store.say(verbNothing[id]);
    }
  };

  return (
    <>
      <svg className={styles.filters} aria-hidden='true'>
        {Object.entries(visionMatrices).map(([name, values]) => (
          <filter key={name} id={`vision-${name}`}>
            <feColorMatrix type='matrix' values={values} />
          </filter>
        ))}
      </svg>
      <div className={styles.frame}>
        <div
          ref={container}
          className={classNames(styles.map, renderer === 'text' && styles.text, styles[display.vision])}
          role='application'
          aria-label='Dungeon map'
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onBlur={() => setAsking(null)}
        />
        {asking != null && (
          <p className={styles.asking} role='status'>
            {verbQuestion[asking]} {choices.map((choice) => `${choice.letter} ${choice.name}`).join(', ')}. Escape to cancel.
          </p>
        )}
        {renderer === '3d' && (
          <div className={styles.zoom}>
            <button type='button' aria-label='Zoom out' onClick={() => css3d.current?.zoomBy(-1)}>−</button>
            <button type='button' aria-label='Zoom in' onClick={() => css3d.current?.zoomBy(1)}>+</button>
          </div>
        )}
      </div>
    </>
  );
};
