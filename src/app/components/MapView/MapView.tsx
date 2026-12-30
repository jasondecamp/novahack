import classNames from 'classnames';
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { createCss3dView } from '../../../render/css3d/createCss3dView';
import type { Css3dOptions, Css3dView } from '../../../render/css3d/createCss3dView';
import { createTextView } from '../../../render/text/createTextView';
import type { View } from '../../../render/view';
import type { DisplaySettings } from '../../display';
import { useGameStore } from '../../GameContext';
import { commandFor, commandIdForKey, keyOf } from '../../keyMap';
import type { KeyMap } from '../../keyMap';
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
  decoys: display.lookalikes,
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

  const handleKeyDown = (event: KeyboardEvent) => {
    const key = keyOf(event);
    const id = key == null ? undefined : commandIdForKey(keyMap, key);
    if (id == null) return;
    event.preventDefault();
    const command = commandFor(id);
    if (command != null) store.dispatch(command);
    else if (id === 'zoomIn') css3d.current?.zoomBy(1);
    else if (id === 'zoomOut') css3d.current?.zoomBy(-1);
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
        />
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
