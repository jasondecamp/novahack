// @vitest-environment node
import { commandForKey } from './keys';

const press = (code: string, modifiers: Partial<Parameters<typeof commandForKey>[0]> = {}) =>
  commandForKey({ code, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...modifiers });

describe('commandForKey', () => {
  it('moves with the arrow keys and the number pad, diagonals included', () => {
    expect(press('ArrowLeft')).toEqual({ type: 'move', dx: -1, dy: 0 });
    expect(press('Numpad9')).toEqual({ type: 'move', dx: 1, dy: -1 });
  });

  it('digs with Shift and waits with the period', () => {
    expect(press('ArrowUp', { shiftKey: true })).toEqual({ type: 'dig', dx: 0, dy: -1 });
    expect(press('Period')).toEqual({ type: 'wait' });
  });

  it('leaves other keys and browser shortcuts alone', () => {
    expect(press('KeyQ')).toBeUndefined();
    expect(press('ArrowLeft', { altKey: true })).toBeUndefined();
    expect(press('ArrowLeft', { metaKey: true })).toBeUndefined();
  });
});
