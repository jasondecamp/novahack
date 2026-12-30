import { createGame, getPlayer, step } from '../../engine';
import { createTextView } from './createTextView';
import { renderText } from './renderText';

const rowsOf = (container: HTMLElement) => [...container.children].map((row) => row.textContent);

describe('createTextView', () => {
  const start = () => {
    const state = createGame({ seed: 1 });
    const player = getPlayer(state);
    player.x = 5;
    player.y = 3;
    const container = document.createElement('div');
    const view = createTextView(container);
    view.draw(state);
    return { state, container, view };
  };

  it('draws one element per row', () => {
    const { state, container } = start();
    expect(rowsOf(container)).toEqual(renderText(state));
  });

  it('keeps up with the game from its events alone', () => {
    const { state, container, view } = start();
    view.apply(state, step(state, { type: 'dig', dx: 1, dy: 0 }));
    view.apply(state, step(state, { type: 'move', dx: 1, dy: 1 }));
    expect(rowsOf(container)).toEqual(renderText(state));
  });

  it('rewrites only the rows an event touched', () => {
    const { state, container, view } = start();
    const untouched = container.children[8];
    if (untouched == null) throw new Error('Expected a ninth row.');
    untouched.textContent = 'marked';
    view.apply(state, step(state, { type: 'move', dx: 0, dy: -1 }));
    expect(untouched.textContent).toBe('marked');
  });

  it('draws again without doubling up, and removes everything on destroy', () => {
    const { state, container, view } = start();
    view.draw(state);
    expect(container.children).toHaveLength(state.level.height);
    view.destroy();
    expect(container.children).toHaveLength(0);
  });
});
