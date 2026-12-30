import type { GameEvent, GameState } from '../../engine';
import type { View } from '../view';
import { renderRow } from './renderText';

/**
 * The 2D text view: one element per row of the level, inside `container`.
 * After a step it rewrites only the rows the events touched.
 */
export const createTextView = (container: HTMLElement): View => {
  let rows: HTMLElement[] = [];

  const draw = (state: GameState) => {
    rows.forEach((row) => row.remove());
    rows = Array.from({ length: state.level.height }, (_, y) => {
      const row = document.createElement('div');
      row.textContent = renderRow(state, y);
      container.append(row);
      return row;
    });
  };

  const apply = (state: GameState, events: readonly GameEvent[]) => {
    const touched = new Set<number>();
    events.forEach((event) => {
      if (event.type === 'moved') {
        touched.add(event.fromY);
        touched.add(event.toY);
      } else if (event.type === 'terrainChanged') {
        touched.add(event.y);
      }
    });
    touched.forEach((y) => {
      const row = rows[y];
      if (row != null) row.textContent = renderRow(state, y);
    });
  };

  const destroy = () => {
    rows.forEach((row) => row.remove());
    rows = [];
  };

  return { draw, apply, destroy };
};
