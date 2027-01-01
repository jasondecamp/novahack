import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { commandIdForKey, defaultKeyMap } from '../../keyMap';
import type { KeyMap } from '../../keyMap';
import { KeyBindings } from './KeyBindings';

const setup = () => {
  let current: KeyMap = defaultKeyMap();
  const Harness = () => {
    const [keyMap, setKeyMap] = useState(current);
    current = keyMap;
    return <KeyBindings keyMap={keyMap} onChange={setKeyMap} />;
  };
  render(<Harness />);
  return { user: userEvent.setup(), keyMap: () => current };
};

describe('KeyBindings', () => {
  it('lists every command with its keys', () => {
    setup();
    expect(screen.getAllByRole('listitem')).toHaveLength(35);
    expect(screen.getByRole('button', { name: 'Remove Up arrow from Move north' })).toBeInTheDocument();
  });

  it('binds the next key pressed after "Add key"', async () => {
    const { user, keyMap } = setup();
    await user.click(screen.getByRole('button', { name: 'Add key for Wait' }));
    expect(screen.getByRole('button', { name: 'Add key for Wait' })).toHaveTextContent('Press a key…');
    await user.keyboard('s');
    expect(commandIdForKey(keyMap(), 'KeyS')).toBe('wait');
    expect(screen.getByRole('button', { name: 'Add key for Wait' })).toHaveTextContent('Add key');
  });

  it('moves a key that another command already had', async () => {
    const { user, keyMap } = setup();
    await user.click(screen.getByRole('button', { name: 'Add key for Wait' }));
    await user.keyboard('{ArrowLeft}');
    expect(commandIdForKey(keyMap(), 'ArrowLeft')).toBe('wait');
    expect(screen.queryByRole('button', { name: 'Remove Left arrow from Move west' })).not.toBeInTheDocument();
  });

  it('cancels with Escape and binds nothing', async () => {
    const { user, keyMap } = setup();
    await user.click(screen.getByRole('button', { name: 'Add key for Wait' }));
    await user.keyboard('{Escape}');
    expect(keyMap()).toEqual(defaultKeyMap());
    expect(screen.getByRole('button', { name: 'Add key for Wait' })).toHaveTextContent('Add key');
  });

  it('removes a key, and switches to the vi keys and back', async () => {
    const { user, keyMap } = setup();
    await user.click(screen.getByRole('button', { name: 'Remove Up arrow from Move north' }));
    expect(keyMap().moveNorth).toEqual(['Numpad8']);
    await user.click(screen.getByRole('button', { name: 'Use vi keys' }));
    expect(keyMap().moveNorth).toEqual(['KeyK']);
    await user.click(screen.getByRole('button', { name: 'Use arrows and number pad' }));
    expect(keyMap()).toEqual(defaultKeyMap());
  });
});
