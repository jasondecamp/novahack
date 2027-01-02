import classNames from 'classnames';
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { createCss3dView } from '../../../render/css3d/createCss3dView';
import type { Css3dOptions, Css3dView } from '../../../render/css3d/createCss3dView';
import { createTextView } from '../../../render/text/createTextView';
import type { View } from '../../../render/view';
import type { DisplaySettings } from '../../display';
import { useGameSnapshot, useGameStore } from '../../GameContext';
import { inspectThing, inspectTile } from '../../inspect';
import type { Inspection } from '../../inspect';
import { floorVerbs, verbApplies, verbNothing, verbQuestion } from '../../itemVerbs';
import type { Pending, Tick } from '../../itemVerbs';
import {
  commandFor, commandIdForKey, commandLabel, directionOf, isAimed, isItemVerb, itemVerbs, keyLabel, keyOf,
} from '../../keyMap';
import type { CommandId, ItemVerb, KeyMap } from '../../keyMap';
import {
  entryFor, floorGroup, growCount, nothingKey, packGroups, pileGroups, regards, tickEntry, tickWhere, tickedIds, verbGroups,
} from '../../menus';
import type { MenuEntry, MenuGroup } from '../../menus';
import { altarAt, getPlayer, gods, roles } from '../../../engine';
import type { GodId, RoleId } from '../../../engine';
import { ringColours, roleColours } from '../../palette';
import { Menu } from '../Menu/Menu';
import type { MenuHint } from '../Menu/Menu';
import styles from './MapView.module.scss';

type MapViewProps = {
  keyMap: KeyMap;
  display: DisplaySettings;
  /** What the map is waiting to be told, if a command is part way through. */
  pending: Pending | null;
  onPending: (pending: Pending | null) => void;
  /** Carries out a verb on a thing, carried or lying where the player stands, once they have said which. */
  /** `count` is how many of a stack, for the verbs that take a number: without it, the whole stack. */
  onVerb: (verb: ItemVerb, item: { id: number }, count?: number) => void;
  onInspect: (inspection: Inspection) => void;
};

/** A menu over the map, and what its keys do. */
type MenuModel = {
  title: string;
  lines?: readonly string[];
  groups: readonly MenuGroup[];
  hints: readonly MenuHint[];
  onEntry: (entry: MenuEntry) => void;
  /** What Escape does: gives the question up, or goes back a step. */
  leave: () => void;
  /** A key that chose no entry. `id` is the command it is bound to, if any. */
  onKey?: (key: string, id: CommandId | undefined) => void;
};

/** How much of a menu's height a press of Page Up or Page Down moves it by. */
const pageShare = 0.8;

const css3dOptions = (display: DisplaySettings, role: RoleId, god: GodId | undefined): Css3dOptions => ({
  ...roleColours[roles[role].name][display.ground],
  // The ring of light under the player is their god's colour, or the void's own if they have none.
  ring: ringColours[god == null ? 'No god' : gods[god].name][display.ground],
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
 * part way through, the next key belongs to it, whatever it is bound to. A
 * question with a list of answers is put as a menu laid over the map.
 */
export const MapView = ({ keyMap, display, pending, onPending, onVerb, onInspect }: MapViewProps) => {
  const store = useGameStore();
  const { inventory, floor, character, ending, alert, god, question } = useGameSnapshot();
  const { role } = character;
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const css3d = useRef<Css3dView | null>(null);
  const menuBox = useRef<HTMLDivElement>(null);
  const options = useRef(css3dOptions(display, role, god));
  const { renderer } = display;

  useEffect(() => {
    options.current = css3dOptions(display, role, god);
    css3d.current?.setOptions(options.current);
  }, [display, role, god]);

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

  const lookAt = (x: number, y: number) => {
    onPending({ type: 'look', x, y });
    onInspect(inspectTile(store.getState(), x, y));
  };

  const close = () => onPending(null);

  // The menu for what is pending, if it is a question with a list of answers.
  const menuFor = (waiting: Pending): MenuModel | undefined => {
    if (waiting.type === 'item') {
      const { verb, all, count } = waiting;
      // A number typed first says how many of a stack to drop. The other verbs take one thing, and the digits are the floor's.
      const counted = verb === 'drop';
      const groups = verbGroups(verb, inventory, floor, all);
      const suited = verbGroups(verb, inventory, floor).flatMap((group) => group.entries).length;
      const everything = verbGroups(verb, inventory, floor, true).flatMap((group) => group.entries).length;
      const widen = () => onPending({ type: 'item', verb, all: !all, count });
      return {
        title: verbQuestion[verb],
        lines: count == null ? [] : [`Count: ${count}`],
        groups,
        hints: [
          ...(counted ? [{ keys: 'number', does: 'how many of a stack' }] : []),
          { keys: groups.some((group) => group.entries.some((entry) => entry.from === 'floor')) ? 'letter or number' : 'letter', does: 'choose' },
          ...(everything > suited ? [{ keys: '*', does: all ? 'only what suits' : 'everything carried', act: widen }] : []),
          { keys: 'Esc', does: 'cancel', act: close },
        ],
        onEntry: (entry) => {
          close();
          // To wield nothing is to put away what is in hand.
          onVerb(entry.key === nothingKey ? 'takeOff' : verb, entry, count);
        },
        leave: close,
        onKey: (key) => {
          if (key === '*' && everything > suited) widen();
          else if (counted && /^\d$/.test(key)) onPending({ type: 'item', verb, all, count: growCount(count, key) });
        },
      };
    }
    if (waiting.type === 'pile') {
      const { from, ticked, count } = waiting;
      const entries = from === 'floor' ? floor : inventory;
      const tick = (next: readonly Tick[], nextCount?: number) =>
        onPending({ type: 'pile', from, ticked: next, count: nextCount });
      const tickAll = () => tick(entries.map((entry) => ({ id: entry.id })));
      const tickNone = () => tick([]);
      const carryOut = () => {
        close();
        const [first, ...more] = tickedIds(ticked, entries);
        if (first == null) return;
        if (from === 'floor') store.dispatch({ type: 'pickUp', items: [first, ...more] });
        else store.dispatch({ type: 'drop', item: first, more });
      };
      // Only the regards that something here has are offered.
      const sweeps = regards.filter((regard) => entries.some(regard.suits));
      return {
        title: from === 'floor' ? 'Pick up what?' : 'Drop what?',
        lines: count == null ? [] : [`Count: ${count}`],
        groups: from === 'floor' ? pileGroups(floor, ticked) : packGroups(inventory, ticked),
        hints: [
          { keys: 'letter', does: 'tick' },
          { keys: 'number', does: 'how many of a stack' },
          { keys: ',', does: 'all', act: tickAll },
          { keys: '-', does: 'none', act: tickNone },
          ...sweeps.map((regard) => ({ keys: regard.key, does: regard.does, act: () => tick(tickWhere(ticked, entries, regard.suits)) })),
          { keys: 'Enter', does: from === 'floor' ? 'take' : 'drop', act: carryOut },
          { keys: 'Esc', does: 'cancel', act: close },
        ],
        onEntry: (entry) => {
          const stack = entries.find((made) => made.id === entry.id);
          if (stack != null) tick(tickEntry(ticked, stack, count));
        },
        leave: close,
        onKey: (key) => {
          const sweep = sweeps.find((regard) => regard.key === key);
          if (key === ',') tickAll();
          else if (key === '-') tickNone();
          else if (key === 'Enter') carryOut();
          else if (/^\d$/.test(key)) tick(ticked, growCount(count, key));
          else if (sweep != null) tick(tickWhere(ticked, entries, sweep.suits));
        },
      };
    }
    if (waiting.type === 'question') {
      const name = god == null ? 'Your god' : gods[god].name;
      const reply = (yes: boolean) => () => store.dispatch({ type: 'answer', yes });
      const bargain = waiting.about === 'bargain';
      return {
        title: bargain ? `${name} offers you a gift` : `${name} asks for the glyph`,
        lines: bargain
          ? [
            '"Return it to me." Say yes, and you are made whole, every curse you carry is lifted, what you bear is blessed, and all your god gives is yours for the rest of the run.',
            'It is a promise. A god whose gift was taken comes in person for one who breaks it.',
          ]
          : ['Give it up, and the run ends here, won. Keep it, and you must fight your way out past whatever comes for it.'],
        groups: [],
        hints: bargain
          ? [{ keys: 'y', does: 'take the gift', act: reply(true) }, { keys: 'n', does: 'refuse it', act: reply(false) }]
          : [{ keys: 'y', does: 'give up the glyph', act: reply(true) }, { keys: 'n', does: 'keep it', act: reply(false) }],
        onEntry: () => undefined,
        // There is no leaving it unanswered.
        leave: () => undefined,
        onKey: (key) => {
          if (key === 'y') reply(true)();
          else if (key === 'n') reply(false)();
        },
      };
    }
    if (waiting.type === 'pray') {
      const state = store.getState();
      const player = getPlayer(state);
      const altar = altarAt(state.level, player.x, player.y);
      const own = god == null ? undefined : gods[god].name;
      const here = altar == null ? undefined : gods[altar.god].name;
      let lines = ['You have no god. Someone may hear you, or no one.'];
      if (here != null && own == null) lines = [`You are on an altar to ${here}. To pray here is to take ${here} as your god.`];
      else if (here != null && here !== own) lines = [`You are on an altar to ${here}. To pray here is to leave ${own} for ${here}, and ${own} will not take it well.`];
      else if (own != null) lines = [`You will pray to ${own}. A god asked too often, or by one out of favour, is not kind.`];
      const go = () => {
        close();
        store.dispatch({ type: 'pray' });
      };
      return {
        title: 'Pray?',
        lines,
        groups: [],
        hints: [{ keys: 'y', does: 'pray', act: go }, { keys: 'Esc', does: 'do not', act: close }],
        onEntry: () => undefined,
        leave: close,
        onKey: (key) => {
          if (key === 'y' || key === 'Enter') go();
        },
      };
    }
    if (waiting.type === 'pack') {
      const groups = [...packGroups(inventory), ...floorGroup(floor)];
      return {
        title: 'Carrying',
        lines: inventory.length === 0 ? ['Nothing.'] : [],
        groups,
        hints: [
          ...(groups.length > 0 ? [{ keys: floor.length > 0 ? 'letter or number' : 'letter', does: 'look closer' }] : []),
          { keys: 'Esc', does: 'close', act: close },
        ],
        onEntry: (entry) => onPending({ type: 'thing', from: entry.from, id: entry.id }),
        leave: close,
      };
    }
    if (waiting.type === 'thing') {
      const { from, id } = waiting;
      const state = store.getState();
      const item = (from === 'pack' ? state.inventory : state.items).find((thing) => thing.id === id);
      const entry = (from === 'pack' ? inventory : floor).find((thing) => thing.id === id);
      if (item == null || entry == null) return undefined;
      const inspection = inspectThing(state, item);
      // What can be done with it, each by the key the verb is bound to.
      const verbs = ending != null
        ? []
        : itemVerbs.filter((verb) => verbApplies(verb, entry) && (from === 'pack' || floorVerbs.includes(verb)));
      const perform = (verb: ItemVerb) => {
        close();
        onVerb(verb, entry);
      };
      const pickUp = () => {
        close();
        store.dispatch({ type: 'pickUp', items: floor.find((lying) => lying.id === id)?.ids });
      };
      const back = () => onPending({ type: 'pack' });
      const keyFor = (command: CommandId) => {
        const bound = keyMap[command][0];
        return bound == null ? 'click' : keyLabel(bound);
      };
      return {
        title: inspection.title,
        lines: inspection.lines,
        groups: [],
        hints: [
          ...verbs.map((verb) => ({ keys: keyFor(verb), does: commandLabel(verb).toLowerCase(), act: () => perform(verb) })),
          ...(from === 'floor' && ending == null ? [{ keys: keyFor('pickUp'), does: 'pick up', act: pickUp }] : []),
          { keys: 'Esc', does: 'back', act: back },
        ],
        onEntry: () => undefined,
        leave: back,
        onKey: (_key, command) => {
          if (command == null || ending != null) return;
          if (isItemVerb(command) && verbs.includes(command)) perform(command);
          else if (command === 'pickUp' && from === 'floor') pickUp();
        },
      };
    }
    return undefined;
  };

  // A god's question comes before whatever else was pending, and is put whether or not a key was pressed for it.
  const waitingFor: Pending | null = question == null ? pending : { type: 'question', about: question };
  const menu = waitingFor == null ? undefined : menuFor(waitingFor);

  // Starts a command a key is bound to. `count` is a number typed before it, which picking up and dropping heed.
  const begin = (id: CommandId, count?: number) => {
    const command = commandFor(id);
    if (id === 'pickUp') {
      // One thing, or several alike, is taken at once. A pile of different things is chosen from.
      const [only] = floor;
      if (floor.length > 1) onPending({ type: 'pile', from: 'floor', ticked: [], count });
      else store.dispatch({ type: 'pickUp', items: only?.ids.slice(0, count ?? only.ids.length) });
    } else if (command != null) store.dispatch(command);
    else if (id === 'zoomIn') css3d.current?.zoomBy(1);
    else if (id === 'zoomOut') css3d.current?.zoomBy(-1);
    else if (isAimed(id)) onPending({ type: 'direction', use: id });
    else if (id === 'inventory') onPending({ type: 'pack' });
    else if (id === 'pray') onPending({ type: 'pray' });
    else if (id === 'dropMany') {
      if (inventory.length > 0) onPending({ type: 'pile', from: 'pack', ticked: [], count });
      else store.say(verbNothing.drop);
    } else if (id === 'look') {
      const player = store.getState().actors.find((actor) => actor.id === store.getState().playerId);
      if (player != null) lookAt(player.x, player.y);
    } else if (isItemVerb(id)) {
      if (verbGroups(id, inventory, floor).length > 0) onPending({ type: 'item', verb: id, all: false, count: id === 'drop' ? count : undefined });
      else store.say(verbNothing[id]);
    }
  };

  const handlePending = (event: KeyboardEvent, waiting: Pending) => {
    const key = keyOf(event);
    if (key == null) return;
    event.preventDefault();
    const id = commandIdForKey(keyMap, key);
    const direction = id == null ? undefined : directionOf(id);

    if (waiting.type === 'count') {
      // More digits make the number longer. Picking up and dropping take it; any other key only puts it away.
      if (/^\d$/.test(event.key)) onPending({ type: 'count', count: growCount(waiting.count, event.key) ?? waiting.count });
      else {
        onPending(null);
        if (id === 'pickUp' || id === 'drop' || id === 'dropMany') begin(id, waiting.count);
      }
    } else if (waiting.type !== 'direction' && waiting.type !== 'look') {
      // A menu is left only by Escape: a key that means nothing to it is let go by.
      const entry = menu == null ? undefined : entryFor(menu.groups, event.key);
      const box = menuBox.current;
      if (menu == null) close();
      else if (event.key === 'Escape') menu.leave();
      else if (entry != null) menu.onEntry(entry);
      else if (event.key === 'PageDown' && box != null) box.scrollTop += box.clientHeight * pageShare;
      else if (event.key === 'PageUp' && box != null) box.scrollTop -= box.clientHeight * pageShare;
      else menu.onKey?.(event.key, id);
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
    // An alert that holds takes the next key, whatever it is, and only puts itself away.
    if (alert?.hold === true) {
      if (keyOf(event) == null) return;
      event.preventDefault();
      store.acknowledge();
      return;
    }
    if (waitingFor != null) {
      handlePending(event, waitingFor);
      return;
    }
    const key = keyOf(event);
    const id = key == null ? undefined : commandIdForKey(keyMap, key);
    // A number on the top row, if it is bound to nothing, is how many the next command is for.
    if (id == null && /^[1-9]$/.test(event.key) && key != null && !event.shiftKey) {
      event.preventDefault();
      onPending({ type: 'count', count: Number(event.key) });
      return;
    }
    if (id == null) return;
    event.preventDefault();
    begin(id);
  };

  let asking: string | undefined;
  if (pending?.type === 'direction') {
    asking = 'Which way? Press a direction, or Escape to cancel.';
  } else if (pending?.type === 'count') {
    asking = `Count: ${pending.count}. Now pick up or drop; any other key cancels.`;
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
        {alert != null && (
          <p className={styles.alert} role='alert'>
            {alert.text}
            {alert.hold && <span className={styles.more}> Press any key.</span>}
          </p>
        )}
        {menu != null && (
          <Menu
            ref={menuBox}
            title={menu.title}
            lines={menu.lines}
            groups={menu.groups}
            hints={menu.hints}
            onEntry={menu.onEntry}
          />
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
