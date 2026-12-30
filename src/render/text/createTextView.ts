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
  };

  const apply = (state: GameState, events: readonly GameEvent[]) => {
    if (events.some((event) => event.type === 'arrived')) {
      draw(state);
      return;
    }
    // Sight reaches across rows, so a change of sight checks every row; each
    // is rewritten only if what it shows has changed.
    if (events.some((event) => event.type === 'sightChanged' || event.type === 'levelRevealed')) {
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
        event.type === 'pickedUp' || event.type === 'dropped'
      ) {
        write(state, event.y);
      }
    });
  };

  return { draw, apply, destroy: clear };
};
