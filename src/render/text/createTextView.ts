import type { GameEvent, GameState } from '../../engine';
import type { View } from '../view';
import { renderRuns } from './renderText';

export type TextViewOptions = {
  /** The class given to stretches the player remembers but can't see now. */
  rememberedClass?: string;
};

/**
 * The 2D text view: one element per row of the level, inside `container`.
 * After a step it rewrites only the rows that now read differently.
 */
export const createTextView = (container: HTMLElement, { rememberedClass }: TextViewOptions = {}): View => {
  let rows: { element: HTMLElement; key: string }[] = [];
  let cursorAt: { x: number; y: number } | undefined;
  const cursor = document.createElement('span');
  cursor.setAttribute('aria-hidden', 'true');
  cursor.style.cssText = 'position:absolute;top:0;width:1ch;height:100%;outline:2px solid currentColor;pointer-events:none';

  // A row's contents are replaced when it is rewritten, so the cursor is put back after any change.
  const placeCursor = () => {
    cursor.remove();
    const row = cursorAt == null ? undefined : rows[cursorAt.y];
    if (cursorAt == null || row == null) return;
    row.element.style.position = 'relative';
    cursor.style.left = `${cursorAt.x}ch`;
    row.element.append(cursor);
  };

  const write = (state: GameState, y: number) => {
    const row = rows[y];
    if (row == null) return;
    const runs = renderRuns(state, y);
    const key = runs.map((run) => `${run.lit ? '+' : '-'}${run.text}`).join('');
    if (key === row.key) return;
    row.key = key;
    row.element.replaceChildren(...runs.map((run) => {
      const span = document.createElement('span');
      span.textContent = run.text;
      if (!run.lit && rememberedClass != null) span.className = rememberedClass;
      return span;
    }));
  };

  const clear = () => {
    rows.forEach((row) => row.element.remove());
    rows = [];
  };

  const draw = (state: GameState) => {
    clear();
    rows = Array.from({ length: state.level.height }, () => {
      const element = document.createElement('div');
      container.append(element);
      return { element, key: '' };
    });
    rows.forEach((_, y) => write(state, y));
    placeCursor();
  };

  const apply = (state: GameState, events: readonly GameEvent[]) => {
    if (events.some((event) => event.type === 'arrived')) {
      draw(state);
      return;
    }
    // Sight reaches across rows, so a change of sight checks every row; each
    // is rewritten only if what it shows has changed.
    const playerDied = events.some((event) => event.type === 'died' && event.actorId === state.playerId);
    // A prayer may bring something to the level that no other event tells of.
    if (playerDied || events.some((event) => event.type === 'sightChanged' || event.type === 'levelRevealed' || event.type === 'prayed' || event.type === 'defied')) {
      rows.forEach((_, y) => write(state, y));
      return;
    }
    // Others move and die without the player's sight changing.
    events.forEach((event) => {
      if (event.type === 'moved') {
        write(state, event.fromY);
        write(state, event.toY);
      } else if (
        event.type === 'terrainChanged' || event.type === 'died' ||
        event.type === 'pickedUp' || event.type === 'dropped' || event.type === 'taken' || event.type === 'left' ||
        event.type === 'found' || event.type === 'sprung' || event.type === 'disarmed' || event.type === 'landed' ||
        event.type === 'ate' || event.type === 'sickened' || event.type === 'rotted'
      ) {
        write(state, event.y);
      } else if (event.type === 'shifted') {
        // A creature that changes shape changes its letter where it stands.
        const shifted = state.actors.find((actor) => actor.id === event.actorId);
        if (shifted != null) write(state, shifted.y);
      }
    });
  };

  return {
    draw,
    apply: (state, events) => {
      apply(state, events);
      placeCursor();
    },
    setCursor: (at) => {
      cursorAt = at;
      placeCursor();
    },
    destroy: clear,
  };
};
