import classNames from 'classnames';
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { createCss3dView } from '../../../render/css3d/createCss3dView';
import type { Css3dOptions, Css3dView } from '../../../render/css3d/createCss3dView';
import { createTextView } from '../../../render/text/createTextView';
import type { View } from '../../../render/view';
import type { DisplaySettings } from '../../display';
import { useGameSnapshot, useGameStore } from '../../GameContext';
import type { CarriedEntry } from '../../gameStore';
import { inspectTile } from '../../inspect';
import type { Inspection } from '../../inspect';
import { verbApplies, verbNothing, verbQuestion } from '../../itemVerbs';
import type { Pending } from '../../itemVerbs';
import { commandFor, commandIdForKey, directionOf, isAimed, isItemVerb, keyOf } from '../../keyMap';
import type { ItemVerb, KeyMap } from '../../keyMap';
import { roles } from '../../../engine';
import type { RoleId } from '../../../engine';
import { ringColours, roleColours } from '../../palette';
import styles from './MapView.module.scss';

type MapViewProps = {
  keyMap: KeyMap;
  display: DisplaySettings;
  /** What the map is waiting to be told, if a command is part way through. */
  pending: Pending | null;
  onPending: (pending: Pending | null) => void;
  /** Carries out a verb on a thing, once the player has said which. */
  onVerb: (verb: ItemVerb, item: CarriedEntry) => void;
  onInspect: (inspection: Inspection) => void;
};

const css3dOptions = (display: DisplaySettings, role: RoleId): Css3dOptions => ({
  ...roleColours[roles[role].name][display.ground],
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
 *
 * Some commands take more than one key: a verb then a thing's letter, a tool
 * then a direction, a look then wherever the cursor is taken. While one is
 * part way through, the next key belongs to it, whatever it is bound to.
 */
export const MapView = ({ keyMap, display, pending, onPending, onVerb, onInspect }: MapViewProps) => {
  const store = useGameStore();
  const { inventory, character } = useGameSnapshot();
  const { role } = character;
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const css3d = useRef<Css3dView | null>(null);
  const options = useRef(css3dOptions(display, role));
  const { renderer } = display;

  useEffect(() => {
    options.current = css3dOptions(display, role);
    css3d.current?.setOptions(options.current);
  }, [display, role]);

  useEffect(() => {
    if (container.current == null) return undefined;
    let made: View;
    if (renderer === '3d') {
      css3d.current = createCss3dView(container.current, options.current);
      made = css3d.current;
    } else {
      made = createTextView(container.current, { rememberedClass: styles.remembered });
    }
    view.current = made;
    const detach = store.attachView(made);
    return () => {
      detach();
      made.destroy();
      view.current = null;
      css3d.current = null;
    };
  }, [store, renderer]);

  // The cursor shows where a look has got to, and the map takes the keys for
  // whatever is pending, including what was asked for from the inventory.
  const lookX = pending?.type === 'look' ? pending.x : undefined;
  const lookY = pending?.type === 'look' ? pending.y : undefined;
  useEffect(() => {
    view.current?.setCursor(lookX == null || lookY == null ? undefined : { x: lookX, y: lookY });
  }, [lookX, lookY, renderer, store]);
  useEffect(() => {
    if (pending != null) container.current?.focus();
  }, [pending]);

  const choices = pending?.type === 'item' ? inventory.filter((item) => verbApplies(pending.verb, item)) : [];

  const lookAt = (x: number, y: number) => {
    onPending({ type: 'look', x, y });
    onInspect(inspectTile(store.getState(), x, y));
  };

  const handlePending = (event: KeyboardEvent, waiting: Pending) => {
    const key = keyOf(event);
    if (key == null) return;
    event.preventDefault();
    const id = commandIdForKey(keyMap, key);
    const direction = id == null ? undefined : directionOf(id);

    if (waiting.type === 'item') {
      const item = choices.find((choice) => choice.letter === event.key);
      onPending(null);
      if (item != null) onVerb(waiting.verb, item);
    } else if (waiting.type === 'direction') {
      onPending(null);
      if (direction == null) return;
      if (waiting.use === 'throw') store.dispatch({ type: 'throw', item: waiting.item, ...direction });
      else store.dispatch({ type: waiting.use, ...direction });
    } else if (direction != null) {
      const { width, height } = store.getState().level;
      lookAt(
        Math.min(width - 1, Math.max(0, waiting.x + direction.dx)),
        Math.min(height - 1, Math.max(0, waiting.y + direction.dy)),
      );
    } else {
      // Any key that isn't a direction ends the look.
      onPending(null);
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (pending != null) {
      handlePending(event, pending);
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
    else if (isAimed(id)) onPending({ type: 'direction', use: id });
    else if (id === 'look') {
      const player = store.getState().actors.find((actor) => actor.id === store.getState().playerId);
      if (player != null) lookAt(player.x, player.y);
    } else if (isItemVerb(id)) {
      if (inventory.some((item) => verbApplies(id, item))) onPending({ type: 'item', verb: id });
      else store.say(verbNothing[id]);
    }
  };

  let asking: string | undefined;
  if (pending?.type === 'item') {
    asking = `${verbQuestion[pending.verb]} ${choices.map((choice) => `${choice.letter} ${choice.name}`).join(', ')}. Escape to cancel.`;
  } else if (pending?.type === 'direction') {
    asking = 'Which way? Press a direction, or Escape to cancel.';
  } else if (pending?.type === 'look') {
    asking = 'Looking around. Move with the direction keys; any other key stops.';
  }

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
          onBlur={() => onPending(null)}
        />
        {asking != null && <p className={styles.asking} role='status'>{asking}</p>}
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
