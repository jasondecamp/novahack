import { createGame, step } from '../../engine';
import { giveItem, placeItem, testRoom, withLevel } from '../../test/withLevel';
import { createTextView } from './createTextView';
import { renderText } from './renderText';

const rowsOf = (container: HTMLElement) => [...container.children].map((row) => row.textContent);

describe('createTextView', () => {
  const start = (x = 14, y = 5) => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, x, y);
    const container = document.createElement('div');
    const view = createTextView(container, { rememberedClass: 'remembered' });
    view.draw(state);
    return { state, container, view };
  };

  it('draws one element per row', () => {
    const { state, container } = start();
    expect(rowsOf(container)).toEqual(renderText(state));
  });

  it('keeps up with the game from its events alone', () => {
    const { state, container, view } = start();
    giveItem(state, 'pickaxe');
    view.apply(state, step(state, { type: 'dig', dx: 1, dy: 0 }));
    view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    view.apply(state, step(state, { type: 'move', dx: -1, dy: 1 }));
    expect(rowsOf(container)).toEqual(renderText(state));
  });

  it('shows a thing lying on the floor until it is picked up, and again when it is dropped', () => {
    const { state, container, view } = start(2, 1);
    const page = placeItem(state, 'blankPage', 3, 1);
    view.draw(state);
    expect(rowsOf(container)[1]?.startsWith('#.@?')).toBe(true);
    view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    view.apply(state, step(state, { type: 'pickUp' }));
    view.apply(state, step(state, { type: 'move', dx: -1, dy: 0 }));
    expect(rowsOf(container)[1]?.startsWith('#.@.')).toBe(true);
    view.apply(state, step(state, { type: 'drop', item: page.id }));
    view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    expect(rowsOf(container)[1]?.startsWith('#.?@')).toBe(true);
    expect(rowsOf(container)).toEqual(renderText(state));
  });

  it('marks the tile being looked at, through rewrites, without changing what a row reads', () => {
    const { state, container, view } = start(2, 2);
    view.setCursor({ x: 4, y: 2 });
    const marked = () => [...container.children].findIndex((row) => row.querySelector('[aria-hidden]') != null);
    expect(marked()).toBe(2);
    expect(rowsOf(container)).toEqual(renderText(state));
    view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    expect(marked()).toBe(2);
    view.setCursor({ x: 4, y: 3 });
    expect(marked()).toBe(3);
    view.setCursor(undefined);
    expect(marked()).toBe(-1);
  });

  it('marks what is remembered but out of sight', () => {
    const { state, container, view } = start(1, 1);
    for (let moves = 0; moves < 20; moves += 1) view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    expect(container.querySelector('.remembered')?.textContent).toContain('#');
  });

  it('leaves alone the rows that read the same as before', () => {
    const state = createGame({ seed: 1 });
    const container = document.createElement('div');
    const view = createTextView(container);
    view.draw(state);
    const before = [...container.children].map((row) => row.firstChild);
    // A row reads the same only if the same stretches of it are in sight.
    const marked = () => [...container.children].map((row) => row.innerHTML);
    const text = marked();

    const events = [{ dx: 1, dy: 0 } as const, { dx: -1, dy: 0 } as const, { dx: 0, dy: 1 } as const]
      .flatMap((direction) => step(state, { type: 'move', ...direction }));
    expect(events.some((event) => event.type === 'moved')).toBe(true);
    view.apply(state, events);

    const unchanged = marked().flatMap((row, y) => (row === text[y] ? [y] : []));
    expect(unchanged.length).toBeGreaterThan(0);
    expect(unchanged.length).toBeLessThan(text.length);
    unchanged.forEach((y) => expect(container.children[y]?.firstChild).toBe(before[y]));
  });

  it('draws the new level on arriving, at its new size', () => {
    const { state, container, view } = start(17, 6);
    view.apply(state, step(state, { type: 'descend' }));
    expect(container.children).toHaveLength(state.level.height);
    expect(rowsOf(container)).toEqual(renderText(state));
  });

  it('draws again without doubling up, and removes everything on destroy', () => {
    const { state, container, view } = start();
    view.draw(state);
    expect(container.children).toHaveLength(state.level.height);
    view.destroy();
    expect(container.children).toHaveLength(0);
  });
});
