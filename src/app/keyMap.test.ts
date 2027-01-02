// @vitest-environment node
import {
  bindKey, commandFor, commandIdForKey, commandIds, commandLabel, defaultKeyMap, directionOf, keyLabel, keyOf, readKeyMap,
  unbindKey,
  viKeyMap,
} from './keyMap';

const press = (code: string, modifiers: Partial<Parameters<typeof keyOf>[0]> = {}) =>
  keyOf({ code, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...modifiers });

describe('keyOf', () => {
  it('names a key by its position, with Shift in front', () => {
    expect(press('ArrowLeft')).toBe('ArrowLeft');
    expect(press('Period', { shiftKey: true })).toBe('Shift+Period');
  });

  it('leaves modifiers on their own and browser shortcuts alone', () => {
    expect(press('ShiftLeft', { shiftKey: true })).toBeUndefined();
    expect(press('KeyR', { metaKey: true })).toBeUndefined();
    expect(press('ArrowLeft', { altKey: true })).toBeUndefined();
  });
});

describe('the key maps', () => {
  it('give every command a label and an engine command', () => {
    expect(commandIds).toHaveLength(40);
    expect(directionOf('moveSouthWest')).toEqual({ dx: -1, dy: 1 });
    expect(directionOf('digSouthWest')).toBeUndefined();
    expect(commandFor('look')).toBeUndefined();
    expect(commandFor('pickUp')).toEqual({ type: 'pickUp' });
    expect(commandFor('drink')).toBeUndefined();
    expect(commandLabel('takeOff')).toBe('Take off');
    expect(commandFor('ascend')).toEqual({ type: 'ascend' });
    expect(commandFor('zoomIn')).toBeUndefined();
    expect(commandLabel('zoomOut')).toBe('Zoom out');
    expect(commandLabel('moveNorthEast')).toBe('Move north-east');
    expect(commandLabel('digWest')).toBe('Dig west');
    expect(commandLabel('descend')).toBe('Go down stairs');
    expect(commandFor('moveNorthEast')).toEqual({ type: 'move', dx: 1, dy: -1 });
    expect(commandFor('digSouth')).toEqual({ type: 'dig', dx: 0, dy: 1 });
    expect(commandFor('wait')).toEqual({ type: 'wait' });
  });

  it('move with arrows and the number pad by default, and dig with Shift', () => {
    const keyMap = defaultKeyMap();
    expect(commandIdForKey(keyMap, 'ArrowLeft')).toBe('moveWest');
    expect(commandIdForKey(keyMap, 'Numpad9')).toBe('moveNorthEast');
    expect(commandIdForKey(keyMap, 'Shift+ArrowUp')).toBe('digNorth');
    expect(commandIdForKey(keyMap, 'Shift+Period')).toBe('descend');
    expect(commandIdForKey(keyMap, 'Shift+Comma')).toBe('ascend');
    expect(commandIdForKey(keyMap, 'Equal')).toBe('zoomIn');
    expect(commandIdForKey(keyMap, 'NumpadSubtract')).toBe('zoomOut');
    expect(commandIdForKey(keyMap, 'KeyQ')).toBe('drink');
    expect(commandIdForKey(keyMap, 'Shift+KeyW')).toBe('wear');
    expect(commandIdForKey(keyMap, 'Comma')).toBe('pickUp');
    expect(commandIdForKey(keyMap, 'KeyZ')).toBeUndefined();
  });

  it('offer the vi keys as a preset', () => {
    const keyMap = viKeyMap();
    expect(commandIdForKey(keyMap, 'KeyH')).toBe('moveWest');
    expect(commandIdForKey(keyMap, 'KeyY')).toBe('moveNorthWest');
    expect(commandIdForKey(keyMap, 'Shift+KeyJ')).toBe('digSouth');
  });

  it('never bind one key to two commands, in either preset', () => {
    [defaultKeyMap(), viKeyMap()].forEach((keyMap) => {
      const keys = commandIds.flatMap((id) => keyMap[id]);
      expect(new Set(keys).size).toBe(keys.length);
    });
  });
});

describe('rebinding', () => {
  it('adds a key to a command and leaves the original map alone', () => {
    const original = defaultKeyMap();
    const next = bindKey(original, 'wait', 'KeyZ');
    expect(commandIdForKey(next, 'KeyZ')).toBe('wait');
    expect(commandIdForKey(original, 'KeyZ')).toBeUndefined();
  });

  it('takes a key from the command that had it', () => {
    const next = bindKey(defaultKeyMap(), 'wait', 'ArrowLeft');
    expect(commandIdForKey(next, 'ArrowLeft')).toBe('wait');
    expect(next.moveWest).toEqual(['Numpad4']);
  });

  it('removes a key', () => {
    expect(commandIdForKey(unbindKey(defaultKeyMap(), 'ArrowLeft'), 'ArrowLeft')).toBeUndefined();
  });

  it('labels keys for people', () => {
    expect(keyLabel('ArrowUp')).toBe('Up arrow');
    expect(keyLabel('Shift+Numpad8')).toBe('Shift + Number pad 8');
    // A key that types a character is shown as that character, in the case it comes out in.
    expect(keyLabel('KeyH')).toBe('h');
    expect(keyLabel('Shift+KeyH')).toBe('H');
    expect(keyLabel('Period')).toBe('.');
    expect(keyLabel('Shift+Period')).toBe('>');
    expect(keyLabel('Shift+Comma')).toBe('<');
    expect(keyLabel('Shift+Digit8')).toBe('*');
    expect(keyLabel('Shift+ArrowUp')).toBe('Shift + Up arrow');
    expect(keyLabel('Space')).toBe('Space');
  });

  it('reads back a saved map and refuses anything else', () => {
    const saved: unknown = JSON.parse(JSON.stringify(viKeyMap()));
    expect(readKeyMap(saved)).toEqual(viKeyMap());
    expect(readKeyMap(null)).toBeUndefined();
    expect(readKeyMap({ wait: ['Period'] })).toBeUndefined();
    expect(readKeyMap({ ...viKeyMap(), wait: [3, 'Period'] })?.wait).toEqual(['Period']);
  });
});
