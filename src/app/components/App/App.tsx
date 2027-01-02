import { useEffect, useState } from 'react';
import type { Character, GameState } from '../../../engine';
import { defaultDisplay } from '../../display';
import { GameContext } from '../../GameContext';
import { createGameStore } from '../../gameStore';
import type { CarriedEntry, GameStore } from '../../gameStore';
import { inspectThing } from '../../inspect';
import type { Inspection } from '../../inspect';
import type { Pending } from '../../itemVerbs';
import type { ItemVerb } from '../../keyMap';
import { addRecord, readRecords, recordOf } from '../../records';
import { dropSavedGame, keepSavedGame } from '../../savedGame';
import { useKeyMap } from '../../useKeyMap';
import { Creation } from '../Creation/Creation';
import { Display } from '../Display/Display';
import { EndRun } from '../EndRun/EndRun';
import { GameOver } from '../GameOver/GameOver';
import { Inspector } from '../Inspector/Inspector';
import { Inventory } from '../Inventory/Inventory';
import { KeyBindings } from '../KeyBindings/KeyBindings';
import { Legend } from '../Legend/Legend';
import { MapView } from '../MapView/MapView';
import { Messages } from '../Messages/Messages';
import { Records } from '../Records/Records';
import { Sheet } from '../Sheet/Sheet';
import styles from './App.module.scss';

type AppProps = {
  /** A saved game to carry on, if there is one. Without one, the player makes a character first. */
  game?: GameState;
  /** The seed to start a new game on, and the level, if the address asked for them. */
  seed?: number;
  depth?: number;
  /** A number from 0 up to but not including 1, different each time: the shell's own randomness. */
  random: () => number;
};

export const App = ({ game, seed, depth, random }: AppProps) => {
  const [store, setStore] = useState<GameStore | null>(() => (game == null ? null : createGameStore(game)));
  const [records, setRecords] = useState(readRecords);
  const [display, setDisplay] = useState(defaultDisplay);
  const [keyMap, setKeyMap] = useKeyMap();
  const [showKeys, setShowKeys] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [inspection, setInspection] = useState<Inspection | null>(null);

  // The one save is written when the page is put away, not after every step:
  // a whole dungeon is too much to write that often. A run that has ended is
  // dropped at once, so death can't be undone by closing the page in time,
  // and goes into the record of runs.
  useEffect(() => {
    if (store == null) return undefined;
    const keep = () => keepSavedGame(store.getState());
    const whenHidden = () => {
      if (document.visibilityState === 'hidden') keep();
    };
    let recorded = false;
    const unsubscribe = store.subscribe(() => {
      const record = recorded ? undefined : recordOf(store.getState(), new Date());
      if (record == null) return;
      recorded = true;
      dropSavedGame();
      setRecords(addRecord(record));
    });
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', whenHidden);
    return () => {
      unsubscribe();
      window.removeEventListener('pagehide', keep);
      document.removeEventListener('visibilitychange', whenHidden);
    };
  }, [store]);

  const begin = (next: GameStore | null) => {
    setPending(null);
    setInspection(null);
    setStore(next);
  };

  const startRun = (character: Character) => {
    dropSavedGame();
    begin(createGameStore({ seed: seed ?? Math.floor(random() * 2 ** 32), depth, character }));
  };

  if (store == null) {
    return (
      <main className={styles.app}>
        <h1 className={styles.title}>NovaHack</h1>
        <Creation random={random} onStart={startRun} />
        <Records records={records} />
      </main>
    );
  }

  // Cheat mode: the level as it was on arriving, in a run marked for good.
  const restartLevel = () => {
    const restored = store.restartLevel();
    if (restored != null) begin(createGameStore(restored));
  };

  // Giving a run up ends it: it goes into the record as given up, and the
  // player makes a new character.
  const endRun = () => {
    store.abandon();
    begin(null);
  };

  // Looking closely at a thing carried, which takes no turn.
  const inspectEntry = (entry: CarriedEntry) => {
    const item = store.getState().inventory.find((carried) => carried.id === entry.id);
    if (item != null) setInspection(inspectThing(store.getState(), item));
  };

  // A verb and the thing it is for, from a menu or from the inventory panel.
  // Using a tool or throwing a thing asks which way first; everything else is
  // a command for the game.
  const performVerb = (verb: ItemVerb, entry: { id: number }, count?: number) => {
    if (verb === 'apply' || verb === 'throw') {
      setPending({ type: 'direction', item: entry.id, use: verb === 'throw' ? 'throw' : 'dig' });
    } else if (verb === 'drop') {
      // A stack is put down whole, or as many of it as were asked for.
      const { inventory } = store.getState();
      const letter = inventory.find((item) => item.id === entry.id)?.letter;
      const others = inventory.filter((item) => item.letter === letter && item.id !== entry.id).map((item) => item.id);
      store.dispatch({ type: 'drop', item: entry.id, more: others.slice(0, count == null ? others.length : Math.max(0, count - 1)) });
    } else {
      store.dispatch({ type: verb, item: entry.id });
    }
  };

  return (
    <GameContext value={store}>
      <main className={styles.app}>
        <h1 className={styles.title}>NovaHack</h1>
        <div className={styles.play}>
          {/* Everything that belongs with the map stays under it, whatever the panels beside it do. */}
          <div className={styles.main}>
            <MapView
              keyMap={keyMap}
              display={display}
              pending={pending}
              onPending={setPending}
              onVerb={performVerb}
              onInspect={setInspection}
            />
            <Messages />
            <GameOver onNewRun={() => begin(null)} onRestartLevel={restartLevel} />
            <div className={styles.toolbar}>
              <Display settings={display} onChange={setDisplay} />
              <EndRun onEnd={endRun} />
              {/* The seed is for replaying a run, not for playing it, so it keeps out of the way here. */}
              <dl className={styles.seed}>
                <dt>Seed</dt>
                <dd>{store.getSnapshot().seed}</dd>
              </dl>
            </div>
            <p className={styles.help}>
              Click the map to play. Walk into a creature to attack it. Pick things up with the comma, and see
              the key bindings for what to do with them. Stairs lead down (&gt;) and back up (&lt;).
            </p>
            <Legend />
          </div>
          <div className={styles.side}>
            <Sheet />
            <Inventory onVerb={performVerb} onInspect={inspectEntry} />
            <Inspector inspection={inspection} />
          </div>
        </div>
        <button type='button' aria-expanded={showKeys} onClick={() => setShowKeys(!showKeys)}>
          {showKeys ? 'Hide key bindings' : 'Key bindings'}
        </button>
        {showKeys && <KeyBindings keyMap={keyMap} onChange={setKeyMap} />}
        <Records records={records} />
      </main>
    </GameContext>
  );
};
